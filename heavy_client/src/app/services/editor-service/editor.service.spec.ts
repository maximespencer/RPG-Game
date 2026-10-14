import { HttpResponse, HttpStatusCode, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Map as GameMap } from '@common/interfaces/map.interface';
import { of, throwError } from 'rxjs';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { EditorService } from './editor.service';
import SpyObj = jasmine.SpyObj;

describe('EditorService', () => {
    let service: EditorService;
    let httpMock: HttpTestingController;
    let routerSpy: SpyObj<Router>;
    let mockAlertService: SpyObj<AlertService>;
    let mockMapStorageService: {
        getMapInfo: jasmine.Spy;
        saveNewMap: jasmine.Spy;
        saveExistingMap: jasmine.Spy;
        clearMapStorage: jasmine.Spy;
        isNameValid: jasmine.Spy;
        getGameType: jasmine.Spy;
    };
    let mockObjectItemService: {
        resetObjectCounter: jasmine.Spy;
        initiateObjectCount: jasmine.Spy;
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

    beforeEach(() => {
        mockMapStorageService = {
            getMapInfo: jasmine.createSpy('getMapInfo'),
            saveNewMap: jasmine.createSpy('saveNewMap'),
            saveExistingMap: jasmine.createSpy('saveExistingMap'),
            clearMapStorage: jasmine.createSpy('clearMapStorage'),
            isNameValid: jasmine.createSpy('isNameValid'),
            getGameType: jasmine.createSpy('getGameType'),
        };
        mockObjectItemService = {
            resetObjectCounter: jasmine.createSpy('resetObjectCounter'),
            initiateObjectCount: jasmine.createSpy('initiateObjectCount'),
        };
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);
        mockAlertService = jasmine.createSpyObj('AlertService', ['showAlert']);

        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: MapStorageService, useValue: mockMapStorageService },
                { provide: ObjectItemService, useValue: mockObjectItemService },
                { provide: AlertService, useValue: mockAlertService },
            ]
        });

        httpMock = TestBed.inject(HttpTestingController);
        service = TestBed.inject(EditorService);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should return true if map is new', () => {
        expect(service['isMapNew']).toBeTrue();
    });

    it('should return false if map not new', () => {
        service['id'] = '12345';
        expect(service['isMapNew']).toBeFalse();
    });

    it('should return the current board object', () => {
        mockMapStorageService.getMapInfo.and.returnValue(mockMap);
        service.initializeMap();

        expect(service.board).toEqual(mockBoard);
    });

    it('should initialize editor service properties', () => {
        mockMapStorageService.getMapInfo.and.returnValue(mockMap);

        service.initializeMap();

        expect(service['id']).toBe(mockMap._id);
        expect(service.updatedName).toBe(mockMap.name);
        expect(service.updatedDescription).toBe(mockMap.description);
        expect(service.updatedImage).toBe(mockMap.image);
        expect(service['boardSize']).toBe(mockMap.size);
        expect(service['updatedBoardSubject'].value).toEqual(mockMap.board as Board);

        expect(mockObjectItemService.resetObjectCounter).toHaveBeenCalledWith(mockMap.size, mockMap.mode);
        expect(mockObjectItemService.initiateObjectCount).toHaveBeenCalledWith(mockMap.board);
    });

    it('should clear editor properties', () => {
        mockMapStorageService.getMapInfo.and.returnValue(mockMap);
        service.initializeMap();
        service.clearEditorService();

        expect(service['id']).toBe('');
        expect(service.updatedName).toBe('');
        expect(service.updatedDescription).toBe('');
        expect(service.updatedImage).toBe('');
        expect(service['boardSize']).toBe(BoardSize.Small);
        expect(service['updatedBoardSubject'].value).toEqual({ tiles: [] });

        expect(mockMapStorageService.clearMapStorage).toHaveBeenCalled();
    });

    describe('save map', () => {
        it('should save a new map when isMap new and name is valid, and redirect to admin page', () => {
            const mockNewMap = structuredClone(mockMap);
            mockNewMap._id = '';
            mockMapStorageService.getMapInfo.and.returnValue(mockNewMap);
            const successResponse = new HttpResponse({ status: HttpStatusCode.Created, body: 'CREATED' });
            mockMapStorageService.saveNewMap.and.returnValue(of(successResponse));
            mockMapStorageService.isNameValid.and.returnValue(of(true));

            service.initializeMap();
            service.updatedName = 'newTestName';
            const mockMapDto = {
                name: 'newTestName',
                description: mockNewMap.description,
                size: mockNewMap.size,
                mode: mockNewMap.mode,
                image: mockNewMap.image,
                board: mockNewMap.board,
            };
            service.saveMap();

            expect(mockMapStorageService.isNameValid).toHaveBeenCalledWith('newTestName');
            expect(mockMapStorageService.saveNewMap).toHaveBeenCalledWith(mockMapDto);
            expect(mockMapStorageService.saveExistingMap).not.toHaveBeenCalled();
            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapCreateSuccess, AlertType.Success);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
        });

        it('should save an existing map, no name change, and redirect to admin page when successful', () => {
            const mockMapDto = {
                name: mockMap.name,
                description: mockMap.description,
                size: mockMap.size,
                mode: mockMap.mode,
                image: mockMap.image,
                board: structuredClone(mockMap.board),
            };
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            const successResponse = new HttpResponse({ status: HttpStatusCode.Ok, body: 'OK' });
            mockMapStorageService.saveExistingMap.and.returnValue(of(successResponse));

            service.initializeMap();
            service.saveMap();

            expect(mockMapStorageService.isNameValid).not.toHaveBeenCalled();
            expect(mockMapStorageService.saveExistingMap).toHaveBeenCalledWith(mockMap._id, jasmine.objectContaining(mockMapDto));
            expect(mockMapStorageService.saveNewMap).not.toHaveBeenCalled();
            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapSaveSuccess, AlertType.Success);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
        });

        it('should not save a map if the name is invalid', (done) => {
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            mockMapStorageService.isNameValid.and.returnValue(of(false));

            service.initializeMap();
            service.updatedName = 'takenName';
            service.saveMap();

            setTimeout(() => {
                expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapNameUnavailable, AlertType.Error);
                done();
            }, 0);
        });

        it('should handle name checking failure, alert user and not save a map', () => {
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            mockMapStorageService.isNameValid.and.returnValue(throwError(() => new Error(AlertMessage.UnknownError)));

            service.initializeMap();
            service.updatedName = 'descriptionName';
            service.saveMap();

            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.UnknownError, AlertType.Error);
        });

        it('should go back to the management view when the save is forbidden', () => {
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            mockMapStorageService.saveExistingMap.and.returnValue(throwError(() => new Error(AlertMessage.MapForbidden)));

            service.initializeMap();
            service.saveMap();

            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapForbidden, AlertType.Error);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
        });

        it('should go back to the management view when the map vanished', () => {
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            mockMapStorageService.saveExistingMap.and.returnValue(throwError(() => new Error(AlertMessage.MapNotFound)));

            service.initializeMap();
            service.saveMap();

            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapNotFound, AlertType.Error);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
        });

        it('should handle saving failure and alert user', () => {
            mockMapStorageService.getMapInfo.and.returnValue(mockMap);
            mockMapStorageService.isNameValid.and.returnValue(of(true));
            mockMapStorageService.saveExistingMap.and.returnValue(throwError(() => new Error(AlertMessage.UnknownError)));

            service.initializeMap();
            service.updatedName = 'differentName';
            service.saveMap();

            expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.UnknownError, AlertType.Error);
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });
    });
});
