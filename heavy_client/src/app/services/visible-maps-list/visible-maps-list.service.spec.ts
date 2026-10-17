import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { environment } from 'src/environments/environment';
import { VisibleMapsService } from './visible-maps-list.service';

describe('VisibleMapsService', () => {
  let service: VisibleMapsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting(), VisibleMapsService]
    });
    service = TestBed.inject(VisibleMapsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return exactly what the server lists as playable, private maps included', () => {
    service.fetchPlayableMaps().subscribe((maps) => {
      expect(maps.map((map) => map._id)).toEqual(['2', '3']);
    });

    httpMock.expectOne(`${environment.serverUrl}/api/maps/playable`).flush([mockMaps[1], mockMaps[2]]);
  });

  it('should return maps array from API', () => {
    service.fetchPlayableMaps().subscribe((maps) => {
      expect(maps).toEqual(mockMaps);
    });

    const req = httpMock.expectOne(`${environment.serverUrl}/api/maps/playable`);
    expect(req.request.method).toBe('GET');
    req.flush(mockMaps);
  });

  it('should return empty array if API returns null', () => {
    service.fetchPlayableMaps().subscribe((maps) => {
      expect(maps).toEqual([]);
      expect(maps.length).toBe(0);
    });

    const req = httpMock.expectOne(`${environment.serverUrl}/api/maps/playable`);
    req.flush(null);
  });

  it('should handle HTTP error and throw ServerProblem error', () => {
    service.fetchPlayableMaps().subscribe({
      next: () => fail('Expected an error, but got success response'),
      error: (error) => {
        expect(error).toBeInstanceOf(Error);
        expect(error.message).toBe(MapErrorResponses.ServerProblem);
      },
    });

    const req = httpMock.expectOne(`${environment.serverUrl}/api/maps/playable`);
    expect(req.request.method).toBe('GET');
    req.flush({}, { status: 500, statusText: MapErrorResponses.ServerProblem });
  });
});
