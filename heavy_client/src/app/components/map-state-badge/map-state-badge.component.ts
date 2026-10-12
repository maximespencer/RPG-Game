import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MAP_STATE_DISPLAY } from '@app/consts/map-state.consts';
import { MapState } from '@common/enums/map-state.enum';

// Read-only state of a map, for viewers who cannot change it.
@Component({
  selector: 'app-map-state-badge',
  imports: [MatIconModule],
  templateUrl: './map-state-badge.component.html',
  styleUrl: './map-state-badge.component.scss',
})
export class MapStateBadgeComponent {
  @Input({ required: true }) state!: MapState;

  get display(): { label: string; icon: string } {
    return MAP_STATE_DISPLAY[this.state];
  }
}
