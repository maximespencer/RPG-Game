import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ObjectItemComponent } from '@app/components/object-item/object-item.component';
import { ToolboxTitleComponent } from '@app/components/toolbox-title/toolbox-title.component';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { objectItems } from '@common/constants/object-items.consts';
import { ObjectType } from '@common/enums/object-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-object-palette',
    standalone: true,
    imports: [ToolboxTitleComponent, MatTooltipModule, DragDropModule, ObjectItemComponent, MatBadgeModule, TranslatePipe],
    templateUrl: './object-palette.component.html',
    styleUrl: './object-palette.component.scss',
})
export class ObjectPaletteComponent implements OnInit, OnDestroy {
    protected objectCounter: Map<ObjectType, number>;
    protected objectItemList = objectItems;
    protected objectType = ObjectType;
    private objectCountSub: Subscription;

    constructor(
        private objectItemService: ObjectItemService,
        private advancedEditorService: AdvancedEditorService,
    ) {}

    ngOnInit() {
        this.objectCountSub = this.objectItemService.objectCounter$.subscribe((objectCounter) => {
            this.objectCounter = objectCounter;
        });
    }

    ngOnDestroy() {
        this.objectCountSub.unsubscribe();
    }

    getObjectDescription(type: ObjectType): string {
        return this.objectItemService.getObjectDescription(type);
    }

    /**
     * Handles item drop into toolbox from tile
     */
    protected onDrop(event: CdkDragDrop<ObjectItem[]>) {
        this.advancedEditorService.handleDropBackInToolbox(event);
    }
}
