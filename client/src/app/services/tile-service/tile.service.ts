import { Injectable } from '@angular/core';
import { isTileEmpty } from '@app/classes-and-functions/tile-helper-function/tile-items-empty';
import { hasItem } from '@app/classes-and-functions/tile-helper-function/tile-items-type';
import { TILES_COST } from '@app/consts/tile-cost-consts';
import { TILE_DESCRIPTIONS } from '@app/consts/tile-description.consts';
import { TILE_IMAGES_PATH } from '@app/utils/tile-image-paths';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class TileService {

  getTileImage(tile: Tile | GameTile): string {
    return TILE_IMAGES_PATH[tile.type];
  }

  getTileDescription(tile: Tile | GameTile): string {
    return TILE_DESCRIPTIONS[tile.type];
  }

  getTileCost(tile: Tile): number {
    /**TODO: change message for when on space ship: 1 for sky */
    return TILES_COST[tile.type];
  }


  getAvatarUrl(tile: GameTile): string {
    const avatar = tile.player?.character.avatarSelected?.avatar;
    return avatar ?? '';
  }

  isDoorTile(tileType: TileType): boolean {
    return tileType === TileType.OpenedDoor || tileType === TileType.ClosedDoor;
  }


  hasSpaceShip(tile: GameTile): boolean {
    return hasItem(ObjectType.Shuttle, tile);
  }

  hasSanctuary(tile: GameTile): boolean {
    return hasItem(ObjectType.FightSanctuary, tile) || hasItem(ObjectType.HealingSanctuary, tile);
  }
  getSanctuaryId(tile: GameTile): string {
    return tile.items.find(item => !!item.sanctuaryId)?.sanctuaryId ?? '';
  }
  isTileNeighbor(fisrtTilePosition: Vec2, secondTilePosition: Vec2): boolean {
    const distanceX = Math.abs(fisrtTilePosition.x - secondTilePosition.x);
    const distanceY = Math.abs(fisrtTilePosition.y - secondTilePosition.y);
    return (distanceX === 1 && distanceY === 0) || (distanceX === 0 && distanceY === 1);
  }
  isSanctuaryNeighborTransitive(tile: GameTile, referencePosition: Vec2, board: GameBoard): boolean {
    if (this.isTileNeighbor(tile.position, referencePosition)) return true;

    const directNeighbors = this.findNeighboringTiles(referencePosition, board);
    const neighborSanctuaryIds = directNeighbors
      .map(t => this.getSanctuaryId(t))
      .filter(id => id);

    const tileSanctuaryId = this.getSanctuaryId(tile);
    if (tileSanctuaryId && neighborSanctuaryIds.includes(tileSanctuaryId)) return true;

    return false;
  }


  findLinkedTilePosition(currTile: GameTile, tiles: GameTile[]) {
    if (!currTile.teleportationData) return;

    const currTileId = currTile.teleportationData.sharedId;
    const sameIdTiles = tiles.filter(tile => tile.teleportationData?.sharedId === currTileId);

    const secondTile = sameIdTiles.find(tile => tile.position.x !== currTile.position.x || tile.position.y !== currTile.position.y);
    if (!secondTile) return;

    return secondTile.position;
  }

  isTileOccupied(tile: GameTile): boolean {
    return !isTileEmpty(tile) || !!tile.player;
  }

  /**
 * Finds neighbor tiles of a given tile
 */
  findNeighboringTiles(currPosition: Vec2, board: GameBoard): GameTile[] {

    const neighborTiles: GameTile[] = [];

    for (const direction of Object.values(DIRECTIONS)) {
      const tilePosition = this.getTranslatedPosition(currPosition, direction);

      const tile = this.getTileFromPosition(tilePosition, board.tiles);
      if (tile) neighborTiles.push(tile);
    }

    return neighborTiles;
  }

  /**
   * Finds a tile position after a translation by a direction vector
   */
  getTranslatedPosition(currPosition: Vec2, direction: Vec2): Vec2 {
    const newPosition: Vec2 = { x: -1, y: -1 };
    newPosition.x = currPosition.x + direction.x;
    newPosition.y = currPosition.y + direction.y;

    return newPosition;
  }

  /**
   *  Finds a tile in an array with its position
   */
  getTileFromPosition(position: Vec2, tiles: GameTile[]): GameTile | undefined {
    const tile = tiles.find((tileFound) => tileFound.position.x === position.x && tileFound.position.y === position.y);
    return tile;
  }

  /**
   * Finds number of a tile type in a tile array
   */
  getNumTileTypeInArray(tileType: TileType, tiles: GameTile[]): number {
    const nTiles = tiles.filter(tile => tile.type === tileType);
    return nTiles.length;
  }
}
