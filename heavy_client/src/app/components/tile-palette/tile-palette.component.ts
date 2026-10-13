import { Component, OnDestroy, OnInit } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';
import { TileComponent } from '@app/components/tile/tile.component';
import { ToolboxTitleComponent } from '@app/components/toolbox-title/toolbox-title.component';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-tile-palette',
    imports: [ToolboxTitleComponent, TileComponent, MatTooltip, TranslatePipe],
    templateUrl: './tile-palette.component.html',
    styleUrl: './tile-palette.component.scss',
})
export class TilePaletteComponent implements OnInit, OnDestroy {
    protected tileType = TileType;
    protected activeTile: TileType | null = null;
    private activeTileSubscription: Subscription;

    protected readonly toolTiles: Tile[] = [
        { type: TileType.Ice, position: { x: 0, y: 0 }, item: null },
        { type: TileType.Teleportation, position: { x: 0, y: 0 }, item: null },
        { type: TileType.ClosedDoor, position: { x: 0, y: 0 }, item: null },
        { type: TileType.Wall, position: { x: 0, y: 0 }, item: null },
        { type: TileType.Sky, position: { x: 0, y: 0 }, item: null },
    ];

    constructor(
        private tileService: TileService,
        private tileApplicationService: TileApplicationService,
        private advancedEditorService: AdvancedEditorService,
        private editorService: EditorService,
    ) {}

    ngOnInit() {
        this.activeTileSubscription = this.tileApplicationService.selectedTileType$.subscribe((tileType) => {
            this.activeTile = tileType;
        });
    }

    ngOnDestroy(): void {
        this.activeTileSubscription.unsubscribe();
    }

    protected getTileDescription(tile: Tile | GameTile) {
        return this.tileService.getTileDescription(tile);
    }

    /**
     * Sets the active selected tile type
     */
    protected selectTile(tileType: TileType): void {
        if (this.activeTile === tileType) {
            this.tileApplicationService.setActiveTile(null);
        } else {
            this.tileApplicationService.setActiveTile(tileType);
        }
    }

    /**
     * Checks is tile is selected type
     */
    protected isTileSelected(tileType: TileType): boolean {
        return tileType === this.activeTile;
    }

    protected canPlaceTeleportation(): boolean {
        return this.advancedEditorService.isWithinTeleportationPairLimit(this.editorService.board);
    }
}
