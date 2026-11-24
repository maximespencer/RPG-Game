import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { resolve } from 'path';
import * as sharp from 'sharp';
import { Worker } from 'worker_threads';
import { renderPreview } from './map-preview.worker';

const PREVIEW_SIZE = 400;
const MAX_PREVIEW_BYTES = 200000;
const assetsPath = resolve(__dirname, '../../assets/map-preview');

describe('map preview renderer', () => {
    it('renders raster tiles, objects and teleportation numbers at every supported board size', async () => {
        for (const size of [BoardSize.Small, BoardSize.Medium, BoardSize.Large]) {
            const tiles = Array.from({ length: size * size }, (_, index) => ({
                type: Object.values(TileType)[index % Object.values(TileType).length],
                position: { x: index % size, y: Math.floor(index / size) },
                item: { type: Object.values(ObjectType)[index % Object.values(ObjectType).length] },
                teleportationData: { pairIndex: 1, sharedId: 'pair-1', overWrittenTile: null },
            }));
            const image = await renderPreview({ size, board: { tiles }, assetsPath });
            const buffer = Buffer.from(image.split(',')[1], 'base64');
            const metadata = await sharp(buffer).metadata();
            expect(metadata.format).toBe('jpeg');
            expect(metadata.width).toBe(Math.floor(PREVIEW_SIZE / size) * size);
            expect(metadata.height).toBe(metadata.width);
            expect(buffer.length).toBeLessThan(MAX_PREVIEW_BYTES);
        }
    });

    it('rejects oversized boards and out-of-bounds coordinates', async () => {
        await expect(renderPreview({ size: 100000, board: { tiles: [] }, assetsPath })).rejects.toThrow('Invalid board');
        await expect(renderPreview({ size: 10, board: { tiles: [{
            type: TileType.Sky, position: { x: 10, y: 0 }, item: null,
        }] }, assetsPath })).rejects.toThrow('Invalid tile position');
    });

    it('runs in a separate worker thread and returns a JPEG', async () => {
        const image = await new Promise<string>((resolveImage, reject) => {
            const worker = new Worker(resolve(__dirname, 'map-preview.worker.ts'), {
                execArgv: ['-r', require.resolve('ts-node/register')],
                workerData: { size: 10, board: { tiles: [{ type: 'Sky', position: { x: 0, y: 0 }, item: null }] },
                    assetsPath },
            });
            worker.once('message', (result) => {
                void worker.terminate();
                if (result.error) reject(new Error(result.error));
                else resolveImage(result.image);
            });
            worker.once('error', reject);
            worker.once('exit', (code) => { if (code !== 0) reject(new Error(`worker exit ${code}`)); });
        });
        expect(image).toMatch(/^data:image\/jpeg;base64,/);
    });
});
