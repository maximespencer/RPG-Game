import { HttpClient, HttpErrorResponse, HttpResponse, HttpStatusCode } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MAP_ROUTES } from '@app/consts/map-routes.consts';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { MapDto } from '@app/interfaces/map-dto.interface';
import { BoardService } from '@app/services/board-services/board.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Map as GameMap, Map } from '@common/interfaces/map.interface';
import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { MapStorageService } from './map-storage.service';

describe('MapStorageService', () => {
  let service: MapStorageService;
  let httpClientSpy: jasmine.SpyObj<HttpClient>;
  let activatedRouteSpy: jasmine.SpyObj<ActivatedRoute>;
  let mockBoardService: {
    generateNewBoard: jasmine.Spy;
  };

  const mockBoard: Board = makeBoard(BoardSize.Small, TileType.Sky);

  const mockMap: GameMap = {
    _id: '123',
    name: 'test-name',
    description: 'test-description',
    size: BoardSize.Small,
    board: mockBoard,
    mode: GameType.Classic,
    image: 'test-image',
    state: MapState.Private,
    ownerId: null,
    lastModified: 'test-date'
  };

  const mockMapDto: MapDto = {
    name: mockMap.name,
    description: mockMap.description,
    size: mockMap.size,
    mode: mockMap.mode,
    image: mockMap.image,
    board: mockMap.board as Board,
  };

  beforeEach(() => {

    httpClientSpy = jasmine.createSpyObj('HttpClient', ['get', 'patch', 'post']);
    activatedRouteSpy = jasmine.createSpyObj('ActivatedRoute', ['paramMap', 'url']);

    mockBoardService = {
      generateNewBoard: jasmine.createSpy('generateNewBoard'),
    };
    mockBoardService.generateNewBoard.and.returnValue(mockBoard);

    TestBed.configureTestingModule({
      providers: [{ provide: HttpClient, useValue: httpClientSpy },
      { provide: ActivatedRoute, useValue: activatedRouteSpy },
      { provide: BoardService, useValue: mockBoardService },
      ]
    });
    service = TestBed.inject(MapStorageService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return mapInfo', () => {
    service['mapInfo'] = mockMap;
    expect(service.getMapInfo()).toEqual(mockMap);
  });

  it('should set board size and generate the right empty board', () => {
    service['mapInfo'].board = { tiles: [] };
    service.setBoard(BoardSize.Small);
    expect(service['mapInfo'].size).toBe(BoardSize.Small);
    expect(service['mapInfo'].board).toEqual(mockBoard);
  });

  it('should set game type to given type', () => {
    service.setGameType(GameType.Classic);
    expect(service['mapInfo'].mode).toBe(GameType.Classic);
  });

  it('should clear all mapInfo properties', () => {
    const emptyMap: Map = {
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

    service.clearMapStorage();

    expect(service['mapInfo']).toEqual(emptyMap);
  });

  describe('Saving existing map', () => {
    it('should make a PATCH request with MapDto', () => {
      const mockResponse = { status: HttpStatusCode.Ok, body: 'OK' } as HttpResponse<string>;
      httpClientSpy.patch.and.returnValue(of(mockResponse));

      service.saveExistingMap(mockMap._id, mockMapDto).subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      expect(httpClientSpy.patch).toHaveBeenCalledWith(
        `${environment.serverUrl}${MAP_ROUTES.saveExisting(mockMap._id)}`,
        mockMapDto,
        // eslint disabled to accept type of body
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        { observe: 'response', responseType: 'text' } as any
      );
    });

    it('should propagate error if PATCH request fails', () => {
      httpClientSpy.patch.and.returnValue(throwError(() => 'Server error'));

      service.saveExistingMap(mockMap._id, mockMapDto).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => {
          expect(err.message).toBe(AlertMessage.MapSaveError);
        }
      });
    });
    it('should report a forbidden save distinctly', () => {
      httpClientSpy.patch.and.returnValue(throwError(() => new HttpErrorResponse({ status: HttpStatusCode.Forbidden })));

      service.saveExistingMap(mockMap._id, mockMapDto).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => expect(err.message).toBe(AlertMessage.MapForbidden),
      });
    });

    it('should report a vanished map distinctly', () => {
      httpClientSpy.patch.and.returnValue(throwError(() => new HttpErrorResponse({ status: HttpStatusCode.NotFound })));

      service.saveExistingMap(mockMap._id, mockMapDto).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => expect(err.message).toBe(AlertMessage.MapNotFound),
      });
    });
  });

  describe('Saving new map', () => {
    it('should make a POST request with MapDto', () => {
      const mockResponse = { status: HttpStatusCode.Created, body: 'CREATED' } as HttpResponse<string>;
      httpClientSpy.post.and.returnValue(of(mockResponse));

      service.saveNewMap(mockMapDto).subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      expect(httpClientSpy.post).toHaveBeenCalledWith(
        `${environment.serverUrl}${MAP_ROUTES.saveNew}`,
        mockMapDto,
        // eslint disabled to accept type of body
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        { observe: 'response', responseType: 'text' } as any
      );
    });

    it('should propagate error if POST request fails', () => {
      httpClientSpy.post.and.returnValue(throwError(() => 'Server error'));

      service.saveNewMap(mockMapDto).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => {
          expect(err.message).toBe(AlertMessage.MapSaveError);
        }
      });
    });
  });

  describe('fetch map', () => {
    it('should make a GET request to fetch a map with id', () => {
      const mockFetchMap = {
        _id: '123',
        name: 'test-name',
        description: 'test-description',
        size: 10,
        board: mockBoard,
        mode: 'Classique',
        image: 'test-image',
        state: MapState.Private,
        ownerId: null,
        lastModified: 'test-date'
      };
      httpClientSpy.get.and.returnValue(of(mockFetchMap));

      service.fetchMap(mockMap._id).subscribe(res => {
        expect(res).toEqual(mockMap);
        expect(service['mapInfo']).toEqual(mockMap);

        expect(httpClientSpy.get).toHaveBeenCalledWith(
          `${environment.serverUrl}${MAP_ROUTES.id(mockMap._id)}`
        );
      });
    });

    it('should propagate error if GET request fails', () => {
      httpClientSpy.get.and.returnValue(throwError(() => 'Server error'));

      service.fetchMap(mockMap._id).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => {
          expect(err).toBeInstanceOf(Error);
        }
      });
    });
  });

  describe('validate name', () => {
    it('should make a GET request to check name availability and return true if available', () => {
      httpClientSpy.get.and.returnValue(of({}));

      service.isNameValid(mockMap.name).subscribe((res) => {
        expect(res).toBeTrue();
      });

      expect(httpClientSpy.get).toHaveBeenCalledWith(
        `${environment.serverUrl}${MAP_ROUTES.available(mockMap.name)}`
      );
    });

    it('should make a GET request to check name availability and return false if unavailable', () => {
      const conflictError = { status: HttpStatusCode.Conflict };
      httpClientSpy.get.and.returnValue(throwError(() => conflictError));

      service.isNameValid(mockMap.name).subscribe(res => {
        expect(res).toBeFalse();
      });
    });

    it('should propagate error if GET request fails', () => {
      const serverError = { status: HttpStatusCode.InternalServerError };
      httpClientSpy.get.and.returnValue(throwError(() => serverError));

      service.isNameValid(mockMap.name).subscribe({
        next: () => fail('Expected error, but got success'),
        error: (err) => {
          expect(err).toBeInstanceOf(Error);
          expect(err.message).toBe(AlertMessage.UnknownError);
        }
      });
    });
  });
});
