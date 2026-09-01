import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { environment } from 'src/environments/environment';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let httpMock: HttpTestingController;
  let baseUrl: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
    });
    service = TestBed.inject(AdminService);
    httpMock = TestBed.inject(HttpTestingController);
    baseUrl = `${environment.serverUrl}${MAP_ROUTES.getAll}`;
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('fetchMaps', () => {
    it('should fetch maps successfully', () => {
      service.fetchMaps().subscribe({
        next: (maps) => expect(maps).toEqual(mockMaps),
        error: fail,
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('GET');
      req.flush(mockMaps);
    });

    it('should return empty array if no maps available', () => {
      service.fetchMaps().subscribe({
        next: (maps) => expect(maps).toEqual([]),
        error: fail,
      });

      const req = httpMock.expectOne(baseUrl);
      req.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('should handle server problem', () => {
      service.fetchMaps().subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      const req = httpMock.expectOne(baseUrl);
      req.error(new ProgressEvent('Fetch failed'));
    });
  });

  describe('deleteMap', () => {
    const id = mockMaps[0]._id;

    it('should delete map successfully', () => {
      service.deleteMap(id).subscribe({
        next: (res) => expect(res).toBeNull(),
        error: fail,
      });

      const req = httpMock.expectOne(`${baseUrl}${id}`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });

    it('should handle map already deleted error', () => {
      service.deleteMap(id).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.MapAlreadyDeleted),
      });

      const req = httpMock.expectOne(`${baseUrl}${id}`);
      req.flush(null, { status: 404, statusText: 'Not Found' });
    });

    it('should handle server problem', () => {
      service.deleteMap(id).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      const req = httpMock.expectOne(`${baseUrl}${id}`);
      req.error(new ProgressEvent('Delete failed'));
    });
  });

  describe('toggleMapVisibility', () => {
    const map = mockMaps[1];

    it('should toggle visibility successfully', () => {
      service.toggleMapVisibility(map).subscribe({
        next: (res) => expect(res).toEqual(map),
        error: fail,
      });

      const req = httpMock.expectOne(`${baseUrl}${map._id}/visibility`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(map);
      req.flush(map);
    });

    it('should handle map not found error', () => {
      service.toggleMapVisibility(map).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.MapNotFound),
      });

      const req = httpMock.expectOne(`${baseUrl}${map._id}/visibility`);
      req.flush(null, { status: 404, statusText: 'Not Found' });
    });

    it('should handle server problem', () => {
      service.toggleMapVisibility(map).subscribe({
        next: fail,
        error: (err) => expect(err.message).toBe(MapErrorResponses.ServerProblem),
      });

      const req = httpMock.expectOne(`${baseUrl}${map._id}/visibility`);
      req.error(new ProgressEvent('Toggle failed'));
    });
  });
});
