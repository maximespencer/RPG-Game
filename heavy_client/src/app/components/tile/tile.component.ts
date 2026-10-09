import { NgClass } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AppMaterialModule } from '@app/modules/material.module';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { TileType } from '@common/enums/tile-type.enum';
import { Tile } from '@common/interfaces/tile.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-tile',
    imports: [NgClass, AppMaterialModule, TranslatePipe],
    templateUrl: './tile.component.html',
    styleUrl: './tile.component.scss',
})
export class TileComponent {
    @Input() tile!: Tile;
    @Input() isActive: boolean = false;
    @Input() hideItem: boolean = false;
    @Output() dragStart = new EventEmitter<Tile>();
    @Output() dragEnd = new EventEmitter<void>();
    readonly tileType = TileType;

    constructor(
        private tileService: TileService,
        private objectItemService: ObjectItemService,
    ) {}

    getTileImage(): string {
        return this.tileService.getTileImage(this.tile);
    }

    getItemImage(): string | undefined {
        return (
            this.tile.item?.imagePathSanctuary ??
            (this.tile.item ? this.objectItemService.getObjectImage(this.tile.item.type) : undefined) ??
            this.tileService.getTileImage(this.tile)
        );
    }
    getDragItemImage(): string | undefined {
        return this.tile.item ? this.objectItemService.getObjectImage(this.tile.item.type) : undefined;
    }

    getItemDescription(): string | undefined {
        return this.tile.item ? this.objectItemService.getObjectDescription(this.tile.item.type) : undefined;
    }

    getTeleportationIndex(): number | null {
        return this.tile.teleportationData?.pairIndex ?? null;
    }
}
