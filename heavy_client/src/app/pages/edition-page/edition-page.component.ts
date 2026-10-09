import { Component, DestroyRef, ElementRef, HostListener, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AlertComponent } from '@app/components/alert/alert.component';
import { BoardComponent } from '@app/components/board/board.component';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { GameSettingsComponent } from '@app/components/game-settings/game-settings.component';
import { ObjectPaletteComponent } from '@app/components/object-palette/object-palette.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { TilePaletteComponent } from '@app/components/tile-palette/tile-palette.component';
import { SAVING_MAP_DELAY } from '@app/consts/consts';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AppMaterialModule } from '@app/modules/material.module';
import { AlertService } from '@app/services/alert/alert.service';
import { CaptureService } from '@app/services/capture/capture.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { EditorValidationService } from '@app/services/editor-validation/editor-validation.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
    selector: 'app-edition-page',
    standalone: true,
    imports: [
        BoardComponent,
        ObjectPaletteComponent,
        GameSettingsComponent,
        TilePaletteComponent,
        AppMaterialModule,
        PageHeaderComponent,
        AlertComponent,
        DestructiveDialogComponent,
        MatProgressSpinnerModule,
    ],
    templateUrl: './edition-page.component.html',
    styleUrls: ['./edition-page.component.scss'],
})
export class EditionPageComponent implements OnInit, OnDestroy {
    @ViewChild('board', { read: ElementRef }) boardElement!: ElementRef;

    protected alertMessage: AlertMessage | null = null;
    protected alertType: AlertType = AlertType.Error;

    protected dialogOpen = false;
    protected dialogMessage = '';
    protected isSavingMap = false;

    private readonly destroyRef = inject(DestroyRef);

    constructor(
        private editorService: EditorService,
        private captureService: CaptureService,
        private alertService: AlertService,
        private editorValidationService: EditorValidationService,
        private translateService: TranslateService,
    ) {}

    ngOnInit() {
        this.editorService.initializeMap();

        this.alertService.alertMessage$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => (this.alertType = type));
    }

    ngOnDestroy() {
        this.editorService.clearEditorService();
    }

    /**
     * Handles page reload event
     */
    @HostListener('window:beforeunload', ['$event'])
    onBeforeUnload(event: BeforeUnloadEvent) {
        event.preventDefault();
        event.returnValue = this.translateService.instant('editor.confirmLeave');
    }

    /**
     * Handle map saving if board valid
     */
    protected async saveBoard(): Promise<void> {
        this.isSavingMap = true;

        if (!this.isBoardValid()) {
            this.isSavingMap = false;
            return;
        }

        await new Promise((res) => setTimeout(res, SAVING_MAP_DELAY));

        await this.takeBoardCapture();
        this.editorService.saveMap();
        this.isSavingMap = false;
    }

    /**
     * Closes validation errors pop up
     */
    protected closeDialog(): void {
        this.dialogOpen = false;
        this.dialogMessage = '';
    }

    /**
     * Takes a screen capture of the board
     */
    private async takeBoardCapture(): Promise<void> {
        if (this.boardElement) {
            const imageUrl = await this.captureService.captureElement(this.boardElement.nativeElement);
            this.editorService.updatedImage = imageUrl;
        }
    }

    /**
     * Verifies if the board is valid and informs user is not
     */
    private isBoardValid(): boolean {
        const validationIssues = this.editorValidationService.validateAllFromSnapshot({
            description: this.editorService.updatedDescription,
            gameName: this.editorService.updatedName,
            board: this.editorService.board,
            size: this.editorService.getBoardSize(),
            mode: this.editorService.getGameType(),
        });

        if (validationIssues.ok) return true;

        const issuesList = validationIssues.issues.map((issue) => `• ${this.translateService.instant(issue.code)}`).join('\n');

        this.openDialog(`${this.translateService.instant('editor.fixBeforeSaving')} \n\n${issuesList}`);
        return false;
    }

    /**
     * Open validation errors pop up
     */
    private openDialog(message: string): void {
        this.dialogMessage = message;
        this.dialogOpen = true;
    }
}
