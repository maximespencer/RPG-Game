import { NgClass } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppMaterialModule } from '@app/modules/material.module';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-editor-popup-content',
    imports: [AppMaterialModule, MatDialogModule, MatButtonModule, NgClass, TranslatePipe],
    templateUrl: './editor-popup-content.component.html',
    styleUrl: './editor-popup-content.component.scss',
})
/**
 * Implements pop up in Admin that takes user input for new map creation
 */
export class EditorPopupContentComponent {
    private readonly dialogRef = inject(MatDialogRef<EditorPopupContentComponent>);
    protected boardSize = BoardSize;
    protected selectedBoardSize: BoardSize | null = null;
    protected gameType = GameType;
    protected selectedGameType: GameType | null = null;

    /**
     * Closes pop up when called
     */
    protected onExit(): void {
        this.dialogRef.close();
    }

    /**
     * Sets selectedBoardSize to user chosen size
     */
    protected chooseBoardSize(size: BoardSize): void {
        this.selectedBoardSize = size;
    }

    /**
     * Sets selectedGameType to user chosen type
     */
    protected chooseGameType(gameType: GameType): void {
        this.selectedGameType = gameType;
    }

    /**
     * Verifies if all choices were chosen to allow click on Continue
     */
    protected canContinue(): boolean {
        return Boolean(this.selectedBoardSize && this.selectedGameType);
    }

    /**
     * Handles pop up closing to save user choices
     */
    protected saveChoices(): void {
        this.dialogRef.close({
            boardSize: this.selectedBoardSize,
            gameType: this.selectedGameType,
        });
    }
}
