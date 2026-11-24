import { BoardSize } from '@common/enums/board-size.enum';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { MapPreviewService } from './map-preview.service';

describe('MapPreviewService', () => {
    const job = { _id: 'map-1', previewRevision: 'revision-1', previewAttempts: 0, size: 10, board: { tiles: [] } };
    let service: MapPreviewService;
    let claim: jest.Mock;
    let update: jest.Mock;
    let emit: jest.Mock;
    let render: jest.SpyInstance;

    beforeEach(() => {
        claim = jest.fn().mockResolvedValue(job);
        update = jest.fn().mockResolvedValue({ modifiedCount: 1 });
        emit = jest.fn();
        const maps = {
            findOneAndUpdate: jest.fn(() => ({ select: () => ({ lean: () => ({ exec: claim }) }) })),
            updateOne: jest.fn(() => ({ exec: update })),
        };
        service = new MapPreviewService(maps as never, { emit } as never);
        const renderer = service as unknown as { render: (board: unknown, size: number) => Promise<string> };
        render = jest.spyOn(renderer, 'render').mockResolvedValue('data:image/jpeg;base64,preview');
    });

    afterEach(async () => {
        await service.onModuleDestroy();
        jest.restoreAllMocks();
    });

    it('stores and broadcasts the finished preview only for the claimed revision and lease', async () => {
        await service.processNext();
        expect(render).toHaveBeenCalledWith(job.board, BoardSize.Small);
        const maps = service['maps'];
        expect(maps.updateOne).toHaveBeenCalledWith(
            { _id: job._id, previewRevision: job.previewRevision, previewLease: expect.any(String) },
            { $set: { image: 'data:image/jpeg;base64,preview', previewPending: false, previewLeaseUntil: new Date(0) } },
        );
        expect(emit).toHaveBeenCalledWith(MapEvents.Edited, job._id);
    });

    it('does not broadcast when a newer edit or deletion invalidated the job', async () => {
        update.mockResolvedValue({ modifiedCount: 0 });
        await service.processNext();
        expect(emit).not.toHaveBeenCalled();
        expect(service['maps'].updateOne).toHaveBeenCalledWith(
            expect.objectContaining({ previewRevision: 'revision-1' }), expect.anything(),
        );
    });

    it('processes only one job at a time and leaves rendering outside the save request', async () => {
        let finish: (image: string) => void;
        render.mockImplementation(() => new Promise<string>((resolve) => { finish = resolve; }));
        const running = service.processNext();
        await Promise.resolve();
        await service.processNext();
        expect(claim).toHaveBeenCalledTimes(1);
        finish('preview');
        await running;
    });

    it('retries render failures with a delay without changing the saved map content', async () => {
        render.mockRejectedValue(new Error('worker crashed'));
        jest.spyOn(service['logger'], 'warn').mockImplementation();
        await service.processNext();
        expect(service['maps'].updateOne).toHaveBeenCalledWith(expect.anything(), {
            $set: {
                previewAttempts: 1, previewPending: true,
                previewRetryAt: expect.any(Date), previewLeaseUntil: new Date(0),
            },
        });
        expect(emit).not.toHaveBeenCalled();
    });

    it('stops retrying a permanently invalid board after three attempts', async () => {
        claim.mockResolvedValue({ ...job, previewAttempts: 2 });
        render.mockRejectedValue(new Error('Invalid tile position'));
        jest.spyOn(service['logger'], 'warn').mockImplementation();
        await service.processNext();
        expect(service['maps'].updateOne).toHaveBeenCalledWith(expect.anything(), {
            $set: expect.objectContaining({ previewAttempts: 3, previewPending: false }),
        });
    });

    it('does no work for an empty queue or after shutdown', async () => {
        claim.mockResolvedValue(null);
        await service.processNext();
        expect(render).not.toHaveBeenCalled();
        await service.onModuleDestroy();
        await service.processNext();
        expect(claim).toHaveBeenCalledTimes(1);
    });

    it('recovers polling after a database error', async () => {
        jest.spyOn(service['logger'], 'warn').mockImplementation();
        claim.mockRejectedValueOnce(new Error('database offline')).mockResolvedValueOnce(job);
        await service.processNext();
        await service.processNext();
        expect(render).toHaveBeenCalledTimes(1);
    });
});
