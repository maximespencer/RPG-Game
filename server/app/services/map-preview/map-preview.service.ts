import { Map, MapDocument } from '@app/model/schema/map.schema';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { Model } from 'mongoose';
import { resolve } from 'path';
import { Worker } from 'worker_threads';

const POLL_INTERVAL_MS = 1000;
const WORKER_TIMEOUT_MS = 30000;
const JOB_LEASE_MS = 60000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 5000;

@Injectable()
export class MapPreviewService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(MapPreviewService.name);
    private timer?: ReturnType<typeof setInterval>;
    private worker?: Worker;
    private busy = false;
    private stopping = false;

    constructor(
        @InjectModel(Map.name) private readonly maps: Model<MapDocument>,
        private readonly events: EventEmitter2,
    ) {}

    onModuleInit(): void {
        this.timer = setInterval(() => void this.processNext(), POLL_INTERVAL_MS);
        this.timer.unref();
    }

    async onModuleDestroy(): Promise<void> {
        this.stopping = true;
        clearInterval(this.timer);
        await this.worker?.terminate();
    }

    // Mongo is the durable queue. A lease allows recovery after a restart and prevents multiple
    // server processes from claiming the same revision. Each server runs at most one worker.
    async processNext(): Promise<void> {
        if (this.busy || this.stopping) return;
        this.busy = true;
        try {
            const lease = randomUUID();
            const job = await this.maps.findOneAndUpdate(
                { previewPending: true, previewRetryAt: { $lte: new Date() }, previewLeaseUntil: { $lte: new Date() } },
                { $set: { previewLeaseUntil: new Date(Date.now() + JOB_LEASE_MS), previewLease: lease } },
                { new: true, sort: { previewRetryAt: 1 } },
            ).select('+previewRevision +previewAttempts').lean().exec();
            if (!job || this.stopping) return;

            const filter = { _id: job._id, previewRevision: job.previewRevision, previewLease: lease };
            try {
                const image = await this.render(job.board, Number(job.size));
                const result = await this.maps.updateOne(filter, {
                    $set: { image, previewPending: false, previewLeaseUntil: new Date(0) },
                }).exec();
                // Deleted maps and superseded revisions must never be resurrected or overwritten.
                if (result.modifiedCount) this.events.emit(MapEvents.Edited, job._id.toString());
            } catch (error) {
                if (this.stopping) return; // Keep the lease: another process retries after it expires.
                const attempts = (job.previewAttempts ?? 0) + 1;
                await this.maps.updateOne(filter, { $set: {
                    previewAttempts: attempts,
                    previewPending: attempts < MAX_ATTEMPTS,
                    previewRetryAt: new Date(Date.now() + attempts * RETRY_DELAY_MS),
                    previewLeaseUntil: new Date(0),
                } }).exec();
                this.logger.warn(`Map preview ${job._id}, attempt ${attempts}/${MAX_ATTEMPTS}: ${error}`);
            }
        } catch (error) {
            this.logger.warn(`Map preview queue failed: ${error}`);
        } finally {
            this.busy = false;
        }
    }

    private render(board: Map['board'], size: number): Promise<string> {
        return new Promise((resolveImage, reject) => {
            const worker = new Worker(resolve(__dirname, 'map-preview.worker.js'), {
                workerData: { board, size, assetsPath: resolve(__dirname, '../../assets/map-preview') },
            });
            this.worker = worker;
            const timer = setTimeout(() => finish(new Error('Preview worker timed out')), WORKER_TIMEOUT_MS);
            const finish = (error?: Error, image?: string) => {
                clearTimeout(timer);
                worker.removeAllListeners();
                void worker.terminate();
                if (this.worker === worker) this.worker = undefined;
                if (error) reject(error);
                else resolveImage(image);
            };
            worker.once('message', (result: { image?: string; error?: string }) => {
                if (!result.image) finish(new Error(result.error ?? 'Empty preview'));
                else finish(undefined, result.image);
            });
            worker.once('error', (error) => finish(error));
            worker.once('exit', (code) => finish(new Error(`Preview worker exited before returning an image (${code})`)));
        });
    }
}
