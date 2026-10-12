import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { MapState } from '@common/enums/map-state.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { environment } from 'src/environments/environment';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let httpMock: HttpTestingController;
  const mapsUrl = `${environment.serverUrl}/api/maps`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
    });
    service = TestBed.inject(AdminService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('fetchManageableMaps', () => {
    it('should fetch the manageable maps', () => {
      service.fetchManageableMaps().subscribe({
        next: (maps) => expect(maps).toEqual(mockMaps),
        error: fail,
      });

      const req = httpMock.expectOne(`${mapsUrl}/manageable`);
      expect(req.request.method).toBe('GET');
      req.flush(mockMaps);
    });

    it('should treat an empty body as no maps', () => {
      service.fetchManageableMaps().subscribe({
        next: (maps) => expect(maps).toEqual([]),
        error: fail,
      });

      httpMock.expectOne(`${mapsUrl}/manageable`).flush(null);
    });

    it('should handle server problem', () => {
      service.fetchManageableMaps().subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      httpMock.expectOne(`${mapsUrl}/manageable`).error(new ProgressEvent('Network error'));
    });
  });

  describe('setMapState', () => {
    it('should patch the new state and return the updated map', () => {
      service.setMapState('id-1', MapState.Shared).subscribe({
        next: (map) => expect(map).toEqual(mockMaps[2]),
        error: fail,
      });

      const req = httpMock.expectOne(`${mapsUrl}/id-1/state`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ state: MapState.Shared });
      req.flush(mockMaps[2]);
    });

    it('should report a forbidden state change', () => {
      service.setMapState('id-1', MapState.Public).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.Forbidden),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/state`).flush(null, { status: 403, statusText: 'Forbidden' });
    });

    it('should report a map that is gone', () => {
      service.setMapState('id-1', MapState.Public).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.MapNotFound),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/state`).flush(null, { status: 404, statusText: 'Not Found' });
    });

    it('should handle server problem', () => {
      service.setMapState('id-1', MapState.Public).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/state`).error(new ProgressEvent('Network error'));
    });
  });

  describe('duplicateMap', () => {
    it('should post to the duplicate route and return the copy', () => {
      service.duplicateMap('id-1').subscribe({
        next: (map) => expect(map).toEqual(mockMaps[0]),
        error: fail,
      });

      const req = httpMock.expectOne(`${mapsUrl}/id-1/duplicate`);
      expect(req.request.method).toBe('POST');
      req.flush(mockMaps[0]);
    });

    it('should report a copy name that is already taken', () => {
      service.duplicateMap('id-1').subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.CopyAlreadyExists),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/duplicate`).flush(null, { status: 409, statusText: 'Conflict' });
    });

    it('should report a map that is no longer public', () => {
      service.duplicateMap('id-1').subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.Forbidden),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/duplicate`).flush(null, { status: 403, statusText: 'Forbidden' });
    });

    it('should report a map that is gone', () => {
      service.duplicateMap('id-1').subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.MapNotFound),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/duplicate`).flush(null, { status: 404, statusText: 'Not Found' });
    });

    it('should handle server problem', () => {
      service.duplicateMap('id-1').subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      httpMock.expectOne(`${mapsUrl}/id-1/duplicate`).error(new ProgressEvent('Network error'));
    });
  });

  describe('deleteMap', () => {
    const id = '1';

    it('should delete map successfully', () => {
      service.deleteMap(id).subscribe({
        next: (res) => expect(res).toBeNull(),
        error: fail,
      });

      const req = httpMock.expectOne(`${mapsUrl}/${id}`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });

    it('should handle map already deleted error', () => {
      service.deleteMap(id).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.MapAlreadyDeleted),
      });

      httpMock.expectOne(`${mapsUrl}/${id}`).flush(null, { status: 404, statusText: 'Not Found' });
    });

    it('should report a forbidden delete', () => {
      service.deleteMap(id).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.Forbidden),
      });

      httpMock.expectOne(`${mapsUrl}/${id}`).flush(null, { status: 403, statusText: 'Forbidden' });
    });

    it('should handle server problem', () => {
      service.deleteMap(id).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      httpMock.expectOne(`${mapsUrl}/${id}`).error(new ProgressEvent('Delete failed'));
    });
  });
});
