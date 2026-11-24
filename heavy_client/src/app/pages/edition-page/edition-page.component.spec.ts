import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BoardComponent } from '@app/components/board/board.component';
import { ViolationCode } from '@app/enums/violation-code.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { EditorValidationService } from '@app/services/editor-validation/editor-validation.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Map as GameMap } from '@common/interfaces/map.interface';
import { BehaviorSubject, of } from 'rxjs';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { EditionPageComponent } from './edition-page.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('EditionPageComponent', () => {
    let component: EditionPageComponent;
    let fixture: ComponentFixture<EditionPageComponent>;
    let editorServiceSpy: jasmine.SpyObj<EditorService>;
    let alertServiceSpy: jasmine.SpyObj<AlertService>;
    let editorValidationServiceSpy: jasmine.SpyObj<EditorValidationService>;

    const mockBoard = makeBoard(BoardSize.Small, TileType.Sky);
    const mockMap: GameMap = {
        _id: '123',
        name: 'test-name',
        description: 'test-description',
        size: BoardSize.Small,
        board: mockBoard,
        mode: GameType.Classic,
        image: 'test-image',
        state: MapState.Public,
        ownerId: null,
        lastModified: 'test-date',
    };

    beforeEach(async () => {
        editorServiceSpy = jasmine.createSpyObj('EditorService', [
            'initializeMap',
            'clearEditorService',
            'saveMap',
            'updatedImage',
            'getBoardSize',
            'getGameType',
        ]);

        const boardSubject = new BehaviorSubject(mockBoard);

        Object.defineProperty(editorServiceSpy, 'updatedBoardSubject', {
            get: () => boardSubject,
        });

        Object.defineProperty(editorServiceSpy, 'board', {
            get: () => mockBoard,
        });

        editorServiceSpy.initializeMap.and.callFake(() => {
            editorServiceSpy['id'] = mockMap._id;
            editorServiceSpy.updatedName = mockMap.name;
            editorServiceSpy.updatedDescription = mockMap.description;
            editorServiceSpy.updatedImage = mockMap.image;
            editorServiceSpy['boardSize'] = mockMap.size;
            boardSubject.next(structuredClone(mockBoard));
        });

        editorServiceSpy.clearEditorService.and.callFake(() => {
            editorServiceSpy['id'] = '';
            editorServiceSpy.updatedName = '';
            editorServiceSpy.updatedDescription = '';
            editorServiceSpy.updatedImage = '';
            editorServiceSpy['updatedBoardSubject'].next({ tiles: [] });
        });

        editorServiceSpy.saveMap.and.resolveTo();
        editorServiceSpy.getBoardSize.and.returnValue(mockMap.size);
        editorServiceSpy.getGameType.and.returnValue(GameType.Classic);

        alertServiceSpy = jasmine.createSpyObj('AlertService', ['showAlert'], {
            alertMessage$: of('mock message'),
            alertType$: of('success'),
        });

        editorValidationServiceSpy = jasmine.createSpyObj('EditorValidationService', ['validateAllFromSnapshot']);

        await TestBed.configureTestingModule({
            imports: [EditionPageComponent],
            providers: [
                provideTranslateService(),
                { provide: EditorService, useValue: editorServiceSpy },
                { provide: AlertService, useValue: alertServiceSpy },
                { provide: EditorValidationService, useValue: editorValidationServiceSpy },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
            ],
            schemas: [NO_ERRORS_SCHEMA],
        })
            .overrideComponent(EditionPageComponent, {
                remove: { imports: [BoardComponent] },
                add: { imports: [MockBoardComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(EditionPageComponent);
        component = fixture.componentInstance;
        component['isSavingMap'] = false;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
        expect(editorServiceSpy.initializeMap).toHaveBeenCalled();
    });

    it('should subscribe to alert messages and types', () => {
        /** Eslint disabled because we set it in before each so we know for sure it's not undefined */
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        expect(component['alertMessage']!).toBe('mock message');
        expect(component['alertType']).toBe('success');
    });

    it('ngOnDestroy should call clearEditorService', () => {
        component.ngOnDestroy();
        expect(editorServiceSpy.clearEditorService).toHaveBeenCalled();
    });

    it('onBeforeUnload should prevent default and set returnValue', () => {
        const event: BeforeUnloadEvent = new Event('beforeunload') as BeforeUnloadEvent;
        spyOn(event, 'preventDefault');
        component.onBeforeUnload(event);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(event.returnValue).toBeTruthy();
    });

    describe('saveBoard', () => {
        it('should save board when valid without capturing the DOM', async () => {
            editorValidationServiceSpy.validateAllFromSnapshot.and.returnValue({
                ok: true,
                issues: [],
            });
            await component['saveBoard']();
            expect(editorServiceSpy.saveMap).toHaveBeenCalled();
            expect(component['isSavingMap']).toBeFalse();
        });

        it('keeps the spinner active until persistence responds and prevents duplicate clicks', async () => {
            editorValidationServiceSpy.validateAllFromSnapshot.and.returnValue({ ok: true, issues: [] });
            let finish!: () => void;
            editorServiceSpy.saveMap.and.returnValue(new Promise<void>((resolve) => { finish = resolve; }));
            const saving = component['saveBoard']();
            expect(component['isSavingMap']).toBeTrue();
            await component['saveBoard']();
            expect(editorServiceSpy.saveMap).toHaveBeenCalledTimes(1);
            finish();
            await saving;
            expect(component['isSavingMap']).toBeFalse();
        });

        it('clears the spinner if saving throws', async () => {
            editorValidationServiceSpy.validateAllFromSnapshot.and.returnValue({ ok: true, issues: [] });
            editorServiceSpy.saveMap.and.rejectWith(new Error('network failure'));
            await component['saveBoard']();
            expect(component['isSavingMap']).toBeFalse();
            expect(alertServiceSpy.showAlert).toHaveBeenCalled();
        });

        it('should not save board when invalid', async () => {
            editorValidationServiceSpy.validateAllFromSnapshot.and.returnValue({
                ok: false,
                issues: [{ code: ViolationCode.MissingGameName }],
            });
            await component['saveBoard']();
            expect(editorServiceSpy.saveMap).not.toHaveBeenCalled();
            expect(component['dialogOpen']).toBeTrue();
            expect(component['dialogMessage']).toContain('editor.fixBeforeSaving');
            expect(component['dialogMessage']).toContain(ViolationCode.MissingGameName);
        });
    });

    it('closeDialog should close dialog', () => {
        component['dialogOpen'] = true;
        component['dialogMessage'] = 'Some message';
        component['closeDialog']();
        expect(component['dialogOpen']).toBeFalse();
        expect(component['dialogMessage']).toBe('');
    });
});

// MOCK BOARD COMPONENT FOR THE TESTS
@Component({
    selector: 'app-board',
    template: '',
})
class MockBoardComponent {}
