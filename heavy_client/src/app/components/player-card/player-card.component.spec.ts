import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { PlayerCardComponent } from './player-card.component';

describe('PlayerCardComponent', () => {
    let component: PlayerCardComponent;
    let fixture: ComponentFixture<PlayerCardComponent>;
    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlayerCardComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(PlayerCardComponent);
        component = fixture.componentInstance;
        component.player = {
            playerId: '1',
            socketId: 'socket1',
            isOrganizer: false,
            character: { characterName: 'Alice' },
            position: { x: 0, y: 0 },
            initPosition: { x: 0, y: 0 },
            isActive: true,
        } as unknown as Player;
        fixture.detectChanges();
    });
    it('should create', () => {
        expect(component).toBeTruthy();
    });
    it('should emit removePlayer when onRemoveClick is called', () => {
        spyOn(component.removePlayer, 'emit');
        component.onRemoveClick();
        expect(component.removePlayer.emit).toHaveBeenCalledWith(component.player.playerId);
    });

    describe('isVirtualPlayer', () => {
        it('should return true for a virtual player', () => {
            const virtualPlayer: VirtualPlayer = {
                playerId: '2',
                socketId: 'socket2',
                isOrganizer: false,
                character: { characterName: 'Bot' },
                position: { x: 0, y: 0 },
                initPosition: { x: 0, y: 0 },
                isActive: true,
                isVirtual: true,
            } as unknown as VirtualPlayer;

            expect(component['isVirtualPlayer'](virtualPlayer)).toBeTrue();
        });

        it('should return false for a regular player', () => {
            const regularPlayer: Player = {
                playerId: '3',
                socketId: 'socket3',
                isOrganizer: false,
                character: { characterName: 'Bob' },
                position: { x: 0, y: 0 },
                initPosition: { x: 0, y: 0 },
                isActive: true,
                isVirtual: false,
            } as unknown as Player;

            expect(component['isVirtualPlayer'](regularPlayer)).toBeFalse();
        });
    });
});
