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

    describe('avatars (3.4.1.4)', () => {
        const images = (): string[] =>
            Array.from(fixture.nativeElement.querySelectorAll('img') as NodeListOf<HTMLImageElement>).map((img) => img.getAttribute('src') ?? '');

        it("should show a human's account avatar, with its character's avatar as a badge", () => {
            fixture.componentRef.setInput('player', {
                ...component.player,
                accountAvatar: 'assets/profile-avatars/profile4.webp',
                character: { characterName: 'alice', avatarSelected: { avatar: 'assets/images/avatar2.webp', isTaken: true } },
            });
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.account-avatar').getAttribute('src')).toBe('assets/profile-avatars/profile4.webp');
            expect(fixture.nativeElement.querySelector('.character-avatar').getAttribute('src')).toBe('assets/images/avatar2.webp');
        });

        it('should show only the character avatar when the account photo fails to load', () => {
            fixture.componentRef.setInput('player', {
                ...component.player,
                accountAvatar: 'https://x/removed.png',
                character: { characterName: 'alice', avatarSelected: { avatar: 'assets/images/avatar2.webp', isTaken: true } },
            });
            fixture.detectChanges();
            fixture.nativeElement.querySelector('.account-avatar').dispatchEvent(new Event('error'));
            fixture.detectChanges();

            expect(images()).toEqual(['assets/images/avatar2.webp']);
        });

        it('should show only the character avatar for a virtual player, which has no account', () => {
            fixture.componentRef.setInput('player', {
                ...component.player,
                isVirtual: true,
                character: { characterName: 'Bot', avatarSelected: { avatar: 'assets/images/avatar5.webp', isTaken: true } },
            });
            fixture.detectChanges();

            expect(images()).toEqual(['assets/images/avatar5.webp']);
            expect(fixture.nativeElement.querySelector('.account-avatar')).toBeNull();
        });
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
