import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';


/** 
 * Helper methods for virtual-player-movement
 */
@Injectable()
export class MovementHelperService {
    createTileMap(tiles: GameTile[]): Map<string, GameTile> {
        const map = new Map<string, GameTile>();
        for (const t of tiles) map.set(this.composePositionKey(t.position), t);
        return map;
    }

    composePositionKey(pos: Vec2): string {
        return `${pos.x},${pos.y}`;
    }

    composeEdgeKey(fromPos: Vec2, toPos: Vec2): string {
        return `${fromPos.x},${fromPos.y}->${toPos.x},${toPos.y}`;
    }

    generateNeighbors(currentPos: Vec2): Vec2[] {
        return [
            { x: currentPos.x + 1, y: currentPos.y },
            { x: currentPos.x - 1, y: currentPos.y },
            { x: currentPos.x, y: currentPos.y + 1 },
            { x: currentPos.x, y: currentPos.y - 1 },
        ];
    }

    findTileAtPosition(tiles: GameTile[], targetPos: Vec2): GameTile | undefined {
        return tiles.find(tile => tile.position.x === targetPos.x && tile.position.y === targetPos.y);
    }

    resolveEffectiveTileType(tile: GameTile): TileType | null {
        const { type, items } = tile;

        if (items?.some(obj =>
            obj.type === ObjectType.HealingSanctuary ||
            obj.type === ObjectType.FightSanctuary
        )) {
            return null;
        }

        if (type === TileType.Wall) return null;
        if (type === TileType.Teleportation) return null;
        if (type === TileType.ClosedDoor) return TileType.OpenedDoor;

        return type;
    }

    calculateManhattanDistance(firstPos: Vec2, secondPos: Vec2): number {
        return Math.abs(firstPos.x - secondPos.x) + Math.abs(firstPos.y - secondPos.y);
    }

    checkIsAdjacent(firstPos: Vec2, secondPos: Vec2): boolean {
        return this.calculateManhattanDistance(firstPos, secondPos) === 1;
    }

    buildTeleportPairMap(tiles: GameTile[]): Map<string, Vec2> {
        const teleportTiles = tiles.filter(t => t.type === TileType.Teleportation && t.teleportationData?.sharedId);
        const pairMap = new Map<string, Vec2>();

        const groupedBySharedId = new Map<string, GameTile[]>();

        for (const tile of teleportTiles) {
            const sharedId = tile.teleportationData?.sharedId;
            const group = groupedBySharedId.get(sharedId) || [];
            group.push(tile);
            groupedBySharedId.set(sharedId, group);
        }

        for (const [, group] of groupedBySharedId) {
            if (group.length === 2) {
                const [first, second] = group;
                if (first.player || second.player) {
                    continue;
                }
                pairMap.set(this.composePositionKey(first.position), second.position);
                pairMap.set(this.composePositionKey(second.position), first.position);
            }
        }

        return pairMap;
    }

    findShuttleTiles(tiles: GameTile[]): Set<string> {
        const shuttleTiles = new Set<string>();

        for (const tile of tiles) {
            if (this.hasSkyTileWithShuttle(tiles, tile.position)) {
                shuttleTiles.add(this.composePositionKey(tile.position));
            }
        }

        return shuttleTiles;
    }

    hasSkyTileWithShuttle(tiles: GameTile[], pos: Vec2): boolean {
        const tile = this.findTileAtPosition(tiles, pos);
        if (!tile || tile.type !== TileType.Sky) return false;

        return tile.items?.some(item => item.type === ObjectType.Shuttle) ?? false;
    }
}

