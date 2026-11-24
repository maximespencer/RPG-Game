import type { Board } from '@common/interfaces/board.interface';
import { join } from 'path';
import * as sharp from 'sharp';
import { isMainThread, parentPort, workerData } from 'worker_threads';

interface PreviewInput {
    board: Board;
    size: number;
    assetsPath: string;
}

const TILE_IMAGES = new Map([
    ['Sky', 'space-tile.jpg'], ['Ice', 'ice-tile.jpg'], ['Teleportation', 'galaxy-tile-1.jpg'],
    ['OpenedDoor', 'opened-airlock-tile.png'], ['ClosedDoor', 'closed-airloc-tile.png'],
    ['Wall', 'wall-tile.jpg'], ['Moon', 'ground-tile.jpg'],
]);
const OBJECT_IMAGES = new Map([
    ['Flag', 'flag.png'], ['StartingPoint', 'starting-point.png'], ['Shuttle', 'shuttle.png'],
]);
const PREVIEW_SIZE = 400;
const SMALL_BOARD_SIZE = 10;
const MEDIUM_BOARD_SIZE = 15;
const LARGE_BOARD_SIZE = 20;
const BADGE_WIDTH = 14;
const BADGE_INSET = 15;
const BADGE_CENTER = 8;

function validateBoard(board: Board, size: number): void {
    if (![SMALL_BOARD_SIZE, MEDIUM_BOARD_SIZE, LARGE_BOARD_SIZE].includes(size) ||
        !Array.isArray(board?.tiles) || board.tiles.length > size * size) {
        throw new Error('Invalid board for preview');
    }
}

function tilePosition(position: Board['tiles'][number]['position'], size: number, cell: number) {
    const { x, y } = position ?? {};
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size || y >= size) {
        throw new Error('Invalid tile position');
    }
    return { left: x * cell, top: y * cell };
}

function teleportationBadge(cell: number, pairIndex: number): Buffer {
    return Buffer.from(`<svg width="${cell}" height="${cell}">
        <rect x="${cell - BADGE_INSET}" y="1" width="${BADGE_WIDTH}" height="13" rx="6" fill="#81b3d4"/>
        <text x="${cell - BADGE_CENTER}" y="11" font-size="10" text-anchor="middle" fill="#020025">${pairIndex}</text></svg>`);
}

export async function renderPreview({ board, size, assetsPath }: PreviewInput): Promise<string> {
    validateBoard(board, size);
    sharp.concurrency(1);
    const cell = Math.floor(PREVIEW_SIZE / size);
    const images = new Map<string, Buffer>();
    const layers: sharp.OverlayOptions[] = [];
    const image = async (filename: string, object = false): Promise<Buffer> => {
        const key = `${filename}:${object}`;
        if (!images.has(key)) {
            images.set(key, await sharp(join(assetsPath, filename))
                .resize(cell, cell, { fit: object ? 'contain' : 'cover', background: '#00000000' }).png().toBuffer());
        }
        return images.get(key);
    };
    for (const tile of board.tiles) {
        const position = tilePosition(tile.position, size, cell);
        const filename = TILE_IMAGES.get(tile.type);
        if (!filename) throw new Error('Unknown tile type');
        layers.push({ input: await image(filename), ...position });
        if (tile.item) {
            const object = OBJECT_IMAGES.get(tile.item.type);
            if (!object) throw new Error('Unknown object type');
            layers.push({ input: await image(object, true), ...position });
        }
        const pairIndex = tile.teleportationData?.pairIndex;
        if (tile.type === 'Teleportation' && Number.isInteger(pairIndex) && pairIndex > 0) {
            layers.push({ input: teleportationBadge(cell, pairIndex), ...position });
        }
    }
    const buffer = await sharp({ create: { width: cell * size, height: cell * size, channels: 3, background: '#101020' } })
        .composite(layers).jpeg({ quality: 75 }).toBuffer();
    return `data:image/jpeg;base64,${buffer.toString('base64')}`;
}

if (!isMainThread) {
    renderPreview(workerData as PreviewInput)
        .then((image) => parentPort.postMessage({ image }))
        .catch((error: Error) => parentPort.postMessage({ error: error.message }));
}
