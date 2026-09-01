import { Injectable } from '@angular/core';
import { EVEN_DIVISOR } from '@app/consts/advanced-editor.consts';
import { TERRAIN_TILES_RATIO } from '@app/consts/consts';
import { ViolationCode } from '@app/enums/violation-code.enum';
import { ValidationIssue } from '@app/interfaces/validation-issue.interface';
import { ValidationResult } from '@app/interfaces/validation-result.interface';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { EditorSnapshot } from '@common/interfaces/editor-snapshot.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';


@Injectable({
  providedIn: 'root'
})
export class EditorValidationService {

  constructor(private objectItemService: ObjectItemService) {}

  /**
   * Calls all board validation methods to return validation issues
   */
  validateAllFromSnapshot(snapshot: EditorSnapshot): ValidationResult {
    const { description, gameName, board, size, mode } = snapshot;

    const issues = [
      this.isEmpty(description) ? this.violation(ViolationCode.MissingDescription) : undefined,
      this.isEmpty(gameName) ? this.violation(ViolationCode.MissingGameName) : undefined,
      !this.hasAllStartPointsPlaced(board) ? this.violation(ViolationCode.MissingStartPoints) : undefined,
      !this.isTerrainCoverageValid(board) ? this.violation(ViolationCode.TerrainCoverageBelow50) : undefined,
      !this.isAllTilesAccessible(board, size) ? this.violation(ViolationCode.InaccessibleTerrain) : undefined,
      !this.areAllDoorsPlacementValid(board, size) ? this.violation(ViolationCode.DoorNotBetweenWalls) : undefined,
      !this.areDoorsInsideBoard(board, size) ? this.violation(ViolationCode.DoorOnEdge) : undefined,
      !this.isCtfModeWithFlag(board, mode) ? this.violation(ViolationCode.MissingFlag) : undefined,
      !this.isTeleportationTileCountEven(board) ? this.violation(ViolationCode.TeleportationTileEvenCount) : undefined,

    ].filter((msg): msg is ValidationIssue => msg !== undefined);

    return { ok: issues.length === 0, issues };
  }

  /**
   * Checks if at least 50% of board is terrain tiles 
   */
  private isTerrainCoverageValid(board: Board) {
    let terrainTilesCount = 0;
    const tilesLength = board.tiles.length;

    for (let i = 0; i < tilesLength; i++) {
      const type = board.tiles[i].type;
      const isTerrain =
            type === TileType.Moon ||
            type === TileType.Ice ||
            type === TileType.Sky;

      if (isTerrain) {

        terrainTilesCount++;
      }
    }
    return terrainTilesCount / tilesLength >= TERRAIN_TILES_RATIO;
  }

  /**
   * Checks if a string is empty or only spaces
   */
  private isEmpty(text: string): boolean {
    return !(text && text.trim().length > 0);
  }

  /**
   * Checks if all starting points have been placed
   */
  private hasAllStartPointsPlaced(board: Board): boolean {
    const nStartingPoints: number = this.objectItemService.getNumObjectOnBoard(ObjectType.StartingPoint, board);
    const maxStartingPoints: number = this.objectItemService.determineObjectCount(ObjectType.StartingPoint);

    return maxStartingPoints === nStartingPoints;
  }

  /**
   * Checks if all tiles are accessible from any position
   */
  private isAllTilesAccessible(board: Board, size: BoardSize): boolean {
    const positionTileMap: Map<string, Tile> = this.mapPositionTile(board.tiles);
    const terrainTiles = board.tiles.filter(tile => tile.type === TileType.Sky || tile.type === TileType.Moon || tile.type === TileType.Ice);

    const visitedList = this.dfs(terrainTiles[0], size, positionTileMap);

    for (const tile of terrainTiles) {
      if (!(visitedList.includes(this.vec2ToString(tile.position)))) {
        return false;
      }
    }
    return true;
  }

  /**
   * Check if any door has walls around it on the same axe
   */
  private areAllDoorsPlacementValid(board: Board, size: BoardSize): boolean {
    const positionTileMap: Map<string, Tile> = this.mapPositionTile(board.tiles);
    const doorsTiles = board.tiles.filter(tile => tile.type === TileType.OpenedDoor || tile.type === TileType.ClosedDoor);

    return doorsTiles.every(tile => !!this.isDoorPlacementValid(tile, size, positionTileMap));
  }

  /**
   * Check if any door is on the border of the board
   */
  private areDoorsInsideBoard(board: Board, size: BoardSize): boolean {
    const doorsTiles = board.tiles.filter(tile => tile.type === TileType.OpenedDoor || tile.type === TileType.ClosedDoor);

    return doorsTiles.every(tile => !this.isDoorOnEdge(tile, size));
  }

  /**
   * Checks if a door is on the border of the board
   */
  private isDoorOnEdge(tile: Tile, size: BoardSize): boolean {
    return (
      tile.position.x === 0 ||
      tile.position.y === 0 ||
      tile.position.x === size - 1 ||
      tile.position.y === size - 1
    );
  }

  /**
   * Checks if a door has 2 walls around it on the same axe and 2 terrain tiles on the other
   */
  private isDoorPlacementValid(tile: Tile, size: BoardSize, positionTileMap: Map<string, Tile>): boolean {
    const xNeighbors = this.getXAxisNeighbors(tile, size);
    const yNeighbors = this.getYAxisNeighbors(tile, size);

    const xTypes = this.getNeighborsTypes(xNeighbors, positionTileMap);
    const yTypes = this.getNeighborsTypes(yNeighbors, positionTileMap);

    const xWallCount = xTypes.filter(neighborType => neighborType === TileType.Wall).length;
    const yWallCount = yTypes.filter(neighborType => neighborType === TileType.Wall).length;

    const xDoorCount = xTypes.filter(neighborType => neighborType === TileType.OpenedDoor || neighborType === TileType.ClosedDoor).length;
    const yDoorCount = yTypes.filter(neighborType => neighborType === TileType.OpenedDoor || neighborType === TileType.ClosedDoor).length;

    const validX = (xWallCount === 2) && (yWallCount === 0) && (yDoorCount === 0);
    const validY = (yWallCount === 2) && (xWallCount === 0) && (xDoorCount === 0);

    return validX || validY;
  }

  /**
   * Finds tiles surrounding a tile on the x axis
   */
  private getXAxisNeighbors(tile: Tile, size: BoardSize): Vec2[] {
    const xAxisNeighborsList: Vec2[] = [];

    const bellowNeighbor = this.getBellowNeighbor(tile, size);
    if (bellowNeighbor) xAxisNeighborsList.push(bellowNeighbor);

    const topNeighbor = this.getTopNeighbor(tile, size);
    if (topNeighbor) xAxisNeighborsList.push(topNeighbor);

    return xAxisNeighborsList;
  }

  /**
   * Finds tiles surrounding a tile on the y axis
   */
  private getYAxisNeighbors(tile: Tile, size: BoardSize): Vec2[] {
    const yAxisNeighborsList: Vec2[] = [];

    const rightNeighbor = this.getRightSideNeighbor(tile, size);
    if (rightNeighbor) yAxisNeighborsList.push(rightNeighbor);

    const leftSideNeighbor = this.getLeftSideNeighbor(tile, size);
    if (leftSideNeighbor) yAxisNeighborsList.push(leftSideNeighbor);

    return yAxisNeighborsList;
  }

  /**
   * Finds the type of neighbouring tiles
   */
  private getNeighborsTypes(neighbors: Vec2[], positionTileMap: Map<string, Tile>): TileType[] {
    const tilesType: TileType[] = [];

    for (const neighbor of neighbors) {
      const neighborType = positionTileMap.get(this.vec2ToString(neighbor))?.type;
      if (neighborType) tilesType.push(neighborType);
    }

    return tilesType;
  }

  /**
   * Performs a dfs search to find all tile paths
   */
  private dfs(tile: Tile, size: BoardSize, positionTileMap: Map<string, Tile>, visitedList: string[] = []): string[] {
    const tileSkyNeighbors = this.getTerrainTileNeighbors(tile, size, positionTileMap);

    if (visitedList.includes(this.vec2ToString(tile.position))) return visitedList;
    visitedList.push(this.vec2ToString(tile.position));

    for (const terrainNeighbor of tileSkyNeighbors) {
      const key = this.vec2ToString(terrainNeighbor);
      if (!visitedList.includes(key)) {
        const neighborTile = positionTileMap.get(key);
        if (!!neighborTile) {
          this.dfs(neighborTile, size, positionTileMap, visitedList);
        }
      }
    }
    return visitedList;
  }

  /**
   * Returns neighbouring tiles that are terrain tiles
   */
  private getTerrainTileNeighbors(tile: Tile, size: BoardSize, positionTileMap: Map<string, Tile>): Vec2[] {

    const terrainNeighbors: Vec2[] = [];

    const getters = [
      this.getTopNeighbor(tile, size),
      this.getBellowNeighbor(tile, size),
      this.getLeftSideNeighbor(tile, size),
      this.getRightSideNeighbor(tile, size)
    ];

    for (const getNeighbor of getters) {
      if (getNeighbor && this.isValidTerrainNeighbor(getNeighbor, positionTileMap)) {
        terrainNeighbors.push(getNeighbor);
      }
    }

    return terrainNeighbors;
  }

  /**
   * Find neighbour tile on top of a tile
   */
  private getTopNeighbor(tile: Tile, size: BoardSize): Vec2 | null {
    const x = tile.position.x - 1;
    const y = tile.position.y;
    if (this.isValidNeighbor(x, y, size)) {
      return { x, y };
    }
    return null;
  }


  /**
   * Find neighbour tile under a tile
   */
  private getBellowNeighbor(tile: Tile, size: BoardSize): Vec2 | null {
    const x = tile.position.x + 1;
    const y = tile.position.y;
    if (this.isValidNeighbor(x, y, size)) {
      return { x, y };
    }
    return null;
  }

  /**
   * Finds neighbour tile on the left of a tile
   */
  private getLeftSideNeighbor(tile: Tile, size: BoardSize): Vec2 | null {
    const x = tile.position.x;
    const y = tile.position.y - 1;
    if (this.isValidNeighbor(x, y, size)) {
      return { x, y };
    }
    return null;
  }

  /**
   * Finds neighbour tile on the right of a tile
   */
  private getRightSideNeighbor(tile: Tile, size: BoardSize): Vec2 | null {
    const x = tile.position.x;
    const y = tile.position.y + 1;
    if (this.isValidNeighbor(x, y, size)) {
      return { x, y };
    }
    return null;
  }

  /**
   * Checks if position is a valid tile position on board
   */
  private isValidNeighbor(x: number, y: number, size: BoardSize): boolean {
    return (x >= 0 && x <= size - 1) && (y >= 0 && y <= size - 1);
  }

  /**
   * Checks if neighbour to terrain tile is not a wall
   */
  private isValidTerrainNeighbor(position: Vec2, positionTileMap: Map<string, Tile>): boolean {
    return positionTileMap.get(this.vec2ToString(position))?.type !== TileType.Wall;
  }


  /**
   * Creates a Map object with stringified position and associated tile
   */
  private mapPositionTile(tiles: Tile[]): Map<string, Tile> {
    const positionTileMap = new Map<string, Tile>();

    tiles.forEach((tile: Tile) => {
      positionTileMap.set(this.vec2ToString(tile.position), tile);
    });

    return positionTileMap;
  }

  /**
   * Returns a ValidationIssue object
   */
  private violation(code: ViolationCode): ValidationIssue {
    return { code };
  }

  /*
    Checks if flag is a valid on board
   */
  private hasFlagPlacedOnValidTile(board: Board): boolean {
    return this.objectItemService.getNumObjectOnBoard(ObjectType.Flag, board) === 1;
  }

  /**
   * Transforms Vec2 object into a string
   */
  private vec2ToString(vec2: Vec2): string {
    return `${vec2.x},${vec2.y}`;
  }

  /**
    * Checks if the number of teleportation tiles is even.
    */
  private isTeleportationTileCountEven(board: Board): boolean {
    return board.tiles.filter(tile => tile.type === TileType.Teleportation).length % EVEN_DIVISOR === 0;
  }

  /**
   * Checks if the current mode is CTF and no valid flag is placed on the board.
   */
  private isCtfModeWithFlag(board: Board, mode: GameType): boolean {
    if (mode === GameType.Ctf)
      return this.hasFlagPlacedOnValidTile(board);

    return true;
  }
}
