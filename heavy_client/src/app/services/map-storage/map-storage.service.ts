import { HttpClient, HttpErrorResponse, HttpResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { MapDto } from '@app/interfaces/map-dto.interface';
import { BoardService } from '@app/services/board-services/board.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { Map } from '@common/interfaces/map.interface';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class MapStorageService {

  private mapInfo: Map = {
    _id: '',
    name: '',
    description: '',
    size: BoardSize.Small,
    mode: GameType.Classic,
    image: '',
    lastModified: '',
    state: MapState.Private,
    ownerId: null,
    board: { tiles: [] }
  };

  constructor(private readonly http: HttpClient, private boardService: BoardService) {}

  /**
   * Getter for mapInfo
   */
  getMapInfo(): Map {
    return this.mapInfo;
  }

  /**
 * Sets Board
 */
  setBoard(boardSize: BoardSize): void {
    this.mapInfo.size = boardSize;
    this.mapInfo.board = this.boardService.generateNewBoard(boardSize);
  }

  /**
   * Set Game Type
   */
  setGameType(gameType: GameType): void {
    this.mapInfo.mode = gameType;
  }

  /**
   * Clears all service data structures
   */
  clearMapStorage(): void {
    this.mapInfo = {
      _id: '',
      name: '',
      description: '',
      size: BoardSize.Small,
      mode: GameType.Classic,
      image: '',
      lastModified: '',
      state: MapState.Private,
      ownerId: null,
      board: { tiles: [] }
    };
  }

  /**
   * Sends HTTP PATCH request to save an existing game 
   */
  saveExistingMap(id: string, updatedMap: MapDto): Observable<HttpResponse<string>> {
    return this.http.patch(`${environment.serverUrl}${MAP_ROUTES.saveExisting(id)}`,
      updatedMap, { observe: 'response', responseType: 'text' }).pipe(
        catchError((error: HttpErrorResponse) => {
          // 403: the map went private-to-us meanwhile; 404: it was deleted. Both end the edit.
          const message =
            error.status === HttpStatusCode.Forbidden ? AlertMessage.MapForbidden
            : error.status === HttpStatusCode.NotFound ? AlertMessage.MapNotFound
            : AlertMessage.MapSaveError;
          return throwError(() => new Error(message));
        }));
  }

  /**
   * Send HTTP POST request to save a new game
   */
  saveNewMap(newMap: MapDto): Observable<HttpResponse<string>> {
    return this.http.post(`${environment.serverUrl}${MAP_ROUTES.saveNew}`, newMap, { observe: 'response', responseType: 'text' }).pipe(
      catchError(() => {
        return throwError(() => new Error(AlertMessage.MapSaveError));
      }),
    );
  }

  /**
   * Sends HTTP GET request to fetch a map using it's id
   */
  fetchMap(id: string): Observable<Map> {
    return this.http.get<Map>(`${environment.serverUrl}${MAP_ROUTES.id(id)}`).pipe(
      tap((fetchedMap: Map) => {
        this.mapInfo = this.normalizeMap(fetchedMap);
      }),
      catchError((error) => {
        return throwError(() => new Error(error));
      })
    );
  }

  /**
   * Sends HTTP GET request to check name availability and returns bool
   */
  isNameValid(name: string): Observable<boolean> {
    return this.http.get<void>(`${environment.serverUrl}${MAP_ROUTES.available(name)}`).pipe(
      map(() => true),
      catchError((error) =>
        error.status === HttpStatusCode.Conflict
          ? of(false)
          : throwError(() => new Error(AlertMessage.UnknownError))
      ),
    );
  }

  /**
   * Normalizes type for size and mode in map to match enum types
   */
  private normalizeMap(receivedMap: Map): Map {
    return {
      ...structuredClone(receivedMap),
      size: Number(receivedMap.size) as BoardSize,
      mode: receivedMap.mode as GameType,
    };
  }

}
