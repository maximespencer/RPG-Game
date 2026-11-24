import { HttpResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { MapDto } from '@app/interfaces/map-dto.interface';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Map } from '@common/interfaces/map.interface';
import { BehaviorSubject, catchError, concatMap, EMPTY, filter, Observable, of, tap } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class EditorService {

  updatedName: string = '';
  updatedDescription: string = '';
  updatedImage: string = '';
  private id: string = '';
  private boardSize: BoardSize = BoardSize.Small;
  private gameType: GameType = GameType.Classic;

  private readonly updatedBoardSubject = new BehaviorSubject<Board>({ tiles: [] });
  updatedBoard$: Observable<Board> = this.updatedBoardSubject.asObservable();

  constructor(
    private mapStorageService: MapStorageService,
    private router: Router,
    private objectItemService: ObjectItemService,
    private alertService: AlertService,
  ) {}

  /**
   * Getter for board size
   */
  getBoardSize(): BoardSize {
    return this.boardSize;
  }

  getGameType(): GameType {
    return this.gameType;
  }

  /**
   * Getter for board current value
   */
  get board(): Board {
    return this.updatedBoardSubject.value;
  }

  /**
   * Initializes map info to match map storage
   */
  initializeMap(): void {
    const initialMap: Map = structuredClone(this.mapStorageService.getMapInfo());
    this.id = initialMap._id;
    this.updatedName = initialMap.name;
    this.updatedDescription = initialMap.description;
    this.updatedImage = initialMap.image;
    this.boardSize = initialMap.size;
    this.gameType = initialMap.mode;
    this.updatedBoardSubject.next(structuredClone(initialMap.board) as Board);

    this.objectItemService.resetObjectCounter(this.boardSize, initialMap.mode);
    this.objectItemService.initiateObjectCount(this.updatedBoardSubject.value);
  }


  /**
   * Clears every data saved for editor
   */
  clearEditorService(): void {

    this.mapStorageService.clearMapStorage();

    this.id = '';
    this.updatedName = '';
    this.updatedDescription = '';
    this.updatedImage = '';
    this.boardSize = BoardSize.Small;
    this.updatedBoardSubject.next({ tiles: [] });
  }

  /**
   * Implements logic to save a new or existing map 
   * Resolves after the save response (or a handled validation/request failure).
   */
  saveMap(): Promise<void> {
    let saveObservable: Observable<HttpResponse<string>> | null = null;
    let successMessage: AlertMessage | null = null;

    const mapDto: MapDto = this.createMapDto();
    const id = this.mapStorageService.getMapInfo()._id;

    if (this.isMapNew) {
      saveObservable = this.mapStorageService.saveNewMap(mapDto);
      successMessage = AlertMessage.MapCreateSuccess;

    } else {
      saveObservable = this.mapStorageService.saveExistingMap(id, mapDto);
      successMessage = AlertMessage.MapSaveSuccess;
    }

    return new Promise<void>((resolve) => {
      const responseHandler = this.handleSaveResponse(successMessage);
      this.checkNameAvailability().pipe(
        filter((isValid) => isValid),
        concatMap(() => saveObservable)
      ).subscribe({
        next: responseHandler.next,
        error: (error: Error) => {
          responseHandler.error(error);
          resolve();
        },
        complete: () => resolve(),
      });
    });
  }

  /**
   * Checks if name is available to use and alerts user if not
   */
  private checkNameAvailability(): Observable<boolean> {
    if (this.updatedName === this.mapStorageService.getMapInfo().name) {
      return of(true);
    }

    return this.mapStorageService.isNameValid(this.updatedName).pipe(
      tap((isValid) => {
        if (!isValid) {
          this.alertService.showAlert(AlertMessage.MapNameUnavailable, AlertType.Error);
        }
      }),
      catchError((error) => {
        this.alertService.showAlert(error.message, AlertType.Error);
        return EMPTY;
      }));
  }

  /**
   * Handles response to map saving for new and old maps.
   * Alerts user of output and navigates to admin if successful
   */
  private handleSaveResponse(successMessage: AlertMessage) {
    return {
      next: (response: HttpResponse<string>) => {
        if (response.status === HttpStatusCode.Ok || response.status === HttpStatusCode.Created) {
          this.alertService.showAlert(successMessage, AlertType.Success);
          this.router.navigate(['/admin']);
        }
      },
      error: (error: Error) => {
        this.alertService.showAlert(error.message as AlertMessage, AlertType.Error);
        // The map went private or was deleted meanwhile: nothing left to edit here.
        if (error.message === AlertMessage.MapForbidden || error.message === AlertMessage.MapNotFound) {
          this.router.navigate(['/admin']);
        }
      }
    };
  }

  /**
   * Creates a mapDto
   */
  private createMapDto(): MapDto {
    const updatedMap: Map = structuredClone(this.mapStorageService.getMapInfo());

    return {
      name: this.updatedName,
      description: this.updatedDescription,
      size: updatedMap.size,
      mode: updatedMap.mode,
      board: this.updatedBoardSubject.getValue() as Board,
    } as MapDto;
  }

  /**
   * Getter to check if map is new
   */
  private get isMapNew(): boolean {
    return !this.id;
  };
}
