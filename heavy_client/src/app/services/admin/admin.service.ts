import { HttpClient, HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { Map, MapVisibilityData } from '@common/interfaces/map.interface';
import { catchError, map, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root',
})
export class AdminService {

  constructor(private http: HttpClient) {}

  deleteMap(id: string) {
    return this.http.delete(`${environment.serverUrl}${MAP_ROUTES.deleteExisting(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        let message = MapErrorResponses.ServerProblem;

        if (error.status === HttpStatusCode.NotFound) {
          message = MapErrorResponses.MapAlreadyDeleted;
        }

        return throwError(() => new Error(message));
      }),
    );
  }

  toggleMapVisibility(data: MapVisibilityData) {
    return this.http.patch(`${environment.serverUrl}${MAP_ROUTES.toggleVisibility(data._id)}`, data).pipe(
      catchError((error: HttpErrorResponse) => {
        let message = MapErrorResponses.ServerProblem;

        if (error.status === HttpStatusCode.NotFound) {
          message = MapErrorResponses.MapNotFound;
        }

        return throwError(() => new Error(message));
      }),
    );
  }

  fetchMaps() {
    return this.http.get<Map[]>(`${environment.serverUrl}${MAP_ROUTES.getAll}`).pipe(
      map(maps => maps || []),
      catchError(() => {
        return throwError(() => new Error(MapErrorResponses.ServerProblem));
      }),
    );
  }
}
