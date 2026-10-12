import { HttpClient, HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { MapState } from '@common/enums/map-state.enum';
import { Map } from '@common/interfaces/map.interface';
import { catchError, map, Observable, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root',
})
export class AdminService {

  constructor(private http: HttpClient) {}

  // Public maps and the caller's own maps (3.6.2.15–16): the server filters by the session token.
  fetchManageableMaps(): Observable<Map[]> {
    return this.http.get<Map[] | null>(`${environment.serverUrl}${MAP_ROUTES.manageable}`).pipe(
      map((maps) => maps ?? []),
      catchError(() => throwError(() => new Error(MapErrorResponses.ServerProblem))),
    );
  }

  setMapState(id: string, state: MapState): Observable<Map> {
    return this.http.patch<Map>(`${environment.serverUrl}${MAP_ROUTES.state(id)}`, { state }).pipe(
      catchError((error: HttpErrorResponse) =>
        throwError(() => new Error(AdminService.toMessage(error, MapErrorResponses.MapNotFound)))),
    );
  }

  // 3.6.1.15–19: the server names, owns and privatizes the copy; a taken « _copie » name is a 409.
  duplicateMap(id: string): Observable<Map> {
    return this.http.post<Map>(`${environment.serverUrl}${MAP_ROUTES.duplicate(id)}`, null).pipe(
      catchError((error: HttpErrorResponse) =>
        throwError(() => new Error(AdminService.toMessage(error, MapErrorResponses.MapNotFound)))),
    );
  }

  deleteMap(id: string) {
    return this.http.delete(`${environment.serverUrl}${MAP_ROUTES.delete(id)}`).pipe(
      catchError((error: HttpErrorResponse) =>
        throwError(() => new Error(AdminService.toMessage(error, MapErrorResponses.MapAlreadyDeleted)))),
    );
  }

  private static toMessage(error: HttpErrorResponse, notFoundMessage: MapErrorResponses): MapErrorResponses {
    if (error.status === HttpStatusCode.Forbidden) return MapErrorResponses.Forbidden;
    if (error.status === HttpStatusCode.NotFound) return notFoundMessage;
    if (error.status === HttpStatusCode.Conflict) return MapErrorResponses.CopyAlreadyExists;
    return MapErrorResponses.ServerProblem;
  }
}
