import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { EditorPopupContentComponent } from './editor-popup-content.component';
import SpyObj = jasmine.SpyObj;

describe('EditorPopupComponent', () => {
    let component: EditorPopupContentComponent;
    let fixture: ComponentFixture<EditorPopupContentComponent>;
    let dialogRefSpy: SpyObj<MatDialogRef<EditorPopupContentComponent>>;

    beforeEach(async () => {
        dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

        await TestBed.configureTestingModule({
            imports: [EditorPopupContentComponent],
            providers: [{ provide: MatDialogRef, useValue: dialogRefSpy }, { provide: MAT_DIALOG_DATA, useValue: {} }, provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(EditorPopupContentComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should call dialogRef.close when onExit called', () => {
        component['onExit']();
        expect(dialogRefSpy.close).toHaveBeenCalled();
    });

    it('should set selectedBoardSize to the selected size', () => {
        component['chooseBoardSize'](BoardSize.Medium);
        expect(component['selectedBoardSize']).toEqual(BoardSize.Medium);
    });

    it('should set selectedGameType to the selected type', () => {
        component['chooseGameType'](GameType.Classic);
        expect(component['selectedGameType']).toEqual(GameType.Classic);
    });

    it('should return true only if both choices are selected', () => {
        component['selectedBoardSize'] = BoardSize.Small;
        component['selectedGameType'] = null;
        expect(component['canContinue']()).toBe(false);

        component['selectedGameType'] = GameType.Classic;
        expect(component['canContinue']()).toBe(true);
    });

    it('should call dialogRef.close with boardSize and gameType when saveChoices called', () => {
        component['selectedBoardSize'] = BoardSize.Small;
        component['selectedGameType'] = GameType.Classic;
        component['saveChoices']();

        expect(dialogRefSpy.close).toHaveBeenCalledWith({
            boardSize: BoardSize.Small,
            gameType: GameType.Classic,
        });
    });
});
