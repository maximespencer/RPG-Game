import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { Map } from '@common/interfaces/map.interface';
import { catchError, map, Observable, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class VisibleMapsService {

  constructor(
    private readonly http: HttpClient
  ) {}

  fetchVisibleMaps(): Observable<Map[]> {
    return this.http.get<Map[]>(`${environment.serverUrl}${MAP_ROUTES.getAllVisible}`).pipe(
      map(maps => maps || []),
      catchError(() => {
        return throwError(() => new Error(MapErrorResponses.ServerProblem));
      }),
    );
  }
}


