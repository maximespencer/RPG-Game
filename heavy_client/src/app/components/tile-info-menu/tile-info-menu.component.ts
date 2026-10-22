import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TileService } from '@app/services/tile-service/tile.service';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-tile-info-menu',
    standalone: true,
    imports: [CommonModule, TranslatePipe, NameColorPipe],
    templateUrl: './tile-info-menu.component.html',
    styleUrl: './tile-info-menu.component.scss',
})
export class TileInfoMenuComponent {
    @Input() tile!: GameTile;

    constructor(private tileService: TileService) {}

    protected getAvatarUrl(tile: GameTile) {
        return this.tileService.getAvatarUrl(tile);
    }

    protected getTileDescription(tile: GameTile | Tile) {
        return this.tileService.getTileDescription(tile);
    }
}
