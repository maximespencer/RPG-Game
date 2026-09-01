import { Injectable } from '@angular/core';
import { OBJECT_IMAGES_PATHS } from '@app/utils/object-image-paths';
import { DEFAULT_OBJECT_QUANTITIES } from '@common/constants/default-object-quantities.consts';
import { objectDescriptions } from '@common/constants/object-descriptions.consts';
import { STARTING_POINT_QUANTITIES } from '@common/constants/start-point-quantities.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectQuantity } from '@common/enums/object-quantity.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ObjectItemService {

  private boardSize: BoardSize = BoardSize.Small;
  private gameType: GameType = GameType.Classic;

  private readonly objectCounterSubject = new BehaviorSubject<Map<ObjectType, number>>(new Map());
  objectCounter$: Observable<Map<ObjectType, number>> = this.objectCounterSubject.asObservable();

  private readonly objectTypeList = Object.values(ObjectType);

  /**
   * Resets attribut values to editor values
   */
  resetObjectCounter(boardSize: BoardSize, gameType: GameType): void {
    this.boardSize = boardSize;
    this.gameType = gameType;
    this.initiateObjectCountMax();
  }

  /**
   * Returns the image url for an object type
   */
  getObjectImage(objectType: ObjectType): string {
    return OBJECT_IMAGES_PATHS[objectType];
  }

  /**
   * Returns object description string for an object type
   */
  getObjectDescription(object: ObjectType): string {
    return objectDescriptions[object];
  }

  /**
   * Updates the quantity of one object
   */
  private setObjectCount(objectType: ObjectType, count: number): void {
    const currObjectCounter = this.objectCounterSubject.value;
    currObjectCounter.set(objectType, count);
    this.objectCounterSubject.next(currObjectCounter);
  }

  /**
   * Initializes objectCounter to max object count 
   */
  private initiateObjectCountMax(): void {
    for (const obj of this.objectTypeList) {
      const quantity: number = this.determineObjectCount(obj);
      this.setObjectCount(obj, quantity);
    }
  }

  /**
   * Initialize objectCounter according to current placed items
   */
  initiateObjectCount(board: Board): void {
    this.initiateObjectCountMax();

    // Track which sanctuaries we have already counted
    const countedSanctuaries = new Set<string>();
    for (const tile of board.tiles) {
      if (tile.item) {
        if (tile.item.sanctuaryId) {
          if (!countedSanctuaries.has(tile.item.sanctuaryId)) {
            this.decreaseObjectCount(tile.item.type);
            countedSanctuaries.add(tile.item.sanctuaryId);
          }
        } else {
          this.decreaseObjectCount(tile.item.type);
        }
      }
    }
  }


  /**
   * Decreases object count by 1
   */
  decreaseObjectCount(objectType: ObjectType): void {
    const currObjectCounter = this.objectCounterSubject.value;
    const currCount: number = currObjectCounter.get(objectType) as number;

    this.setObjectCount(objectType, currCount - 1);
  }

  /**
   * Increases object count by 1
   */
  increaseObjectCount(objectType: ObjectType): void {
    const currObjectCounter = this.objectCounterSubject.value;
    const currCount: number = currObjectCounter.get(objectType) as number;

    this.setObjectCount(objectType, currCount + 1);
  }

  /**
   * Counts number of an objecty placed on board
   */

  getNumObjectOnBoard(objectType: ObjectType, board: Board): number {
    return board.tiles.filter(
      (tile) => tile.item && tile.item.type === objectType
    ).length;
  }
  getNumObjectOnGameBoard(objectType: ObjectType, board: GameBoard): number {
    return board.tiles.reduce((count, tile) => {
      return count + tile.items.filter(item => item.type === objectType).length;
    }, 0);
  }

  /**
 * Determines max number of object per item type depending on board size
 */
  determineObjectCount(objectType: ObjectType): number {

    if (objectType === ObjectType.Flag) {
      return this.gameType === GameType.Ctf
        ? ObjectQuantity.FlagQuantityCtf
        : ObjectQuantity.FlagQuantityNormal;
    }

    if (objectType === ObjectType.StartingPoint) {
      return STARTING_POINT_QUANTITIES[this.boardSize];
    }

    // All remaining objectTypes that are not starting point or flag should fall in this category
    return DEFAULT_OBJECT_QUANTITIES[this.boardSize];
  }


}
