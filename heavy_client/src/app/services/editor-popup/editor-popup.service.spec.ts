import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { EditorPopupContentComponent } from '@app/components/editor-popup/editor-popup-content.component';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { of } from 'rxjs';
import { EditorPopupService } from './editor-popup.service';
import SpyObj = jasmine.SpyObj;

describe('EditorPopupService', () => {
    let service: EditorPopupService;
    let dialogSpy: SpyObj<MatDialog>;
    let routerSpy: SpyObj<Router>;
    let httpMock: HttpTestingController;

    let mockMapStorageService: {
        setBoard: jasmine.Spy;
        setGameType: jasmine.Spy;
    };

    beforeEach(() => {
        const dialogRefSpyObj = jasmine.createSpyObj({
            afterClosed: of({ boardSize: BoardSize.Large, gameType: GameType.Classic }), close: null
        });
        dialogSpy = jasmine.createSpyObj('MatDialog', { open: dialogRefSpyObj });
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        mockMapStorageService = {
            setBoard: jasmine.createSpy('setBoard'),
            setGameType: jasmine.createSpy('setGameType')
        };

        TestBed.configureTestingModule({
            providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting(),
                EditorPopupService,
            { provide: MatDialog, useValue: dialogSpy },
            { provide: Router, useValue: routerSpy },
            { provide: MapStorageService, useValue: mockMapStorageService }
            ]
        });

        httpMock = TestBed.inject(HttpTestingController);
        service = TestBed.inject(EditorPopupService);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should open the dialog, handle choices and navigate to editor/new when closed', () => {
        service.openDialog();

        expect(dialogSpy.open).toHaveBeenCalledWith(EditorPopupContentComponent, { height: 'auto', width: '400px' });
        expect(service.boardSize()).toBe(BoardSize.Large);
        expect(service.gameType()).toBe(GameType.Classic);
        expect(mockMapStorageService.setBoard).toHaveBeenCalledWith(BoardSize.Large);
        expect(mockMapStorageService.setGameType).toHaveBeenCalledWith(GameType.Classic);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['edition/new']);
    });
});
