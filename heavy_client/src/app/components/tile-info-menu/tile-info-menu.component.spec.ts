import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TileType } from '@common/enums/tile-type.enum';
import { MOCK_PLAYERS } from '@common/test-utils/mock-players.const.test-utils';
import { provideTranslateService } from '@ngx-translate/core';
import { TileInfoMenuComponent } from './tile-info-menu.component';

describe('TileInfoMenuComponent', () => {
    let component: TileInfoMenuComponent;
    let fixture: ComponentFixture<TileInfoMenuComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TileInfoMenuComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(TileInfoMenuComponent);
        component = fixture.componentInstance;

        component.tile = {
            type: TileType.Sky,
            position: { x: 0, y: 0 },
            items: [],
            player: MOCK_PLAYERS.player1,
        };

        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
