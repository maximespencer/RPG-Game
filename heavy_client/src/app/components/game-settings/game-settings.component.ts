import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ToolboxTitleComponent } from '@app/components/toolbox-title/toolbox-title.component';
import { EditorService } from '@app/services/editor-service/editor.service';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-game-settings',
    standalone: true,
    imports: [ToolboxTitleComponent, MatTooltipModule, TranslatePipe],
    templateUrl: './game-settings.component.html',
    styleUrl: './game-settings.component.scss',
})
export class GameSettingsComponent implements OnInit {
    @Output() saveClicked = new EventEmitter<{ name: string; description: string }>();

    protected name: string = '';
    protected description: string = '';

    constructor(private editorService: EditorService) {}

    ngOnInit() {
        this.name = this.editorService.updatedName;
        this.description = this.editorService.updatedDescription;
    }

    /**
     * Updates name
     */
    protected onNameInput(nameValue: string): void {
        this.name = nameValue;
        this.editorService.updatedName = nameValue;
    }

    /**
     * Updates description
     */
    protected onDescriptionInput(descriptionValue: string): void {
        this.description = descriptionValue;
        this.editorService.updatedDescription = descriptionValue;
    }

    /**
     * Calls editor services methods to save editor map info
     */
    protected onSave(): void {
        this.editorService.updatedName = this.name;
        this.editorService.updatedDescription = this.description;
        this.saveClicked.emit();
    }

    /**
     * Resets map info for edition
     */
    protected onReset(): void {
        this.editorService.initializeMap();

        this.name = this.editorService.updatedName;
        this.description = this.editorService.updatedDescription;
    }
}
