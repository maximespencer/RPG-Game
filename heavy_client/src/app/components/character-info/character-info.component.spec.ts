import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Dice } from '@app/enums/dice.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { provideTranslateService } from '@ngx-translate/core';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { gameTile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { CharacterInfoComponent } from './character-info.component';

const ICE_MALUS = 2;
const LIFE_ATTRIBUTE = 10;
const SPEED_ATTRIBUTE = 5;
const ATTACK_ATTRIBUTE = 3;
const DEFENSE_ATTRIBUTE = 2;
const N_ACTIONS = 2;
const N_MOVES = 4;

describe('CharacterInfoComponent', () => {
    let component: CharacterInfoComponent;
    let fixture: ComponentFixture<CharacterInfoComponent>;
    let attributeServiceSpy: jasmine.SpyObj<AttributeService>;
    let gameCoordinatorSpy: jasmine.SpyObj<GameCoordinatorService>;
    let tileServiceSpy: jasmine.SpyObj<TileService>;

    const mockPlayer: Player = structuredClone(mockPlayers[0]);
    const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    beforeEach(async () => {
        attributeServiceSpy = jasmine.createSpyObj('AttributeService', [
            'getLifeAttribute',
            'getSpeedAttribute',
            'getAttackAttribute',
            'getDefenseAttribute',
            'getDiceAttack',
            'getDiceDefense',
        ]);

        attributeServiceSpy.getLifeAttribute.and.returnValue(LIFE_ATTRIBUTE);
        attributeServiceSpy.getSpeedAttribute.and.returnValue(SPEED_ATTRIBUTE);
        attributeServiceSpy.getAttackAttribute.and.returnValue(ATTACK_ATTRIBUTE);
        attributeServiceSpy.getDefenseAttribute.and.returnValue(DEFENSE_ATTRIBUTE);
        attributeServiceSpy.getDiceAttack.and.returnValue(Dice.Dice4);
        attributeServiceSpy.getDiceDefense.and.returnValue(Dice.Dice6);

        gameCoordinatorSpy = jasmine.createSpyObj<GameCoordinatorService>(
            'GameCoordinatorService',
            [],
            {
                myPlayer: { nLifePoints: 8, nWins: 3 } as Player,
                board: mockBoard,
                nActionsRemaining: N_ACTIONS,
                nMovesRemaining: N_MOVES,
            }
        );

        tileServiceSpy = jasmine.createSpyObj('TileService', ['getTileFromPosition']);

        await TestBed.configureTestingModule({
            imports: [CharacterInfoComponent],
            providers: [
                { provide: AttributeService, useValue: attributeServiceSpy },
                { provide: GameCoordinatorService, useValue: gameCoordinatorSpy },
                { provide: TileService, useValue: tileServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CharacterInfoComponent);
        component = fixture.componentInstance;

        component.player = mockPlayer;

        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('ngOnChanges', () => {
        it('should set attributes and dice correctly when attributeService returns values', () => {
            component.player = mockPlayers[0];

            attributeServiceSpy.getDiceAttack.and.returnValue(Dice.Dice4);
            attributeServiceSpy.getDiceDefense.and.returnValue(Dice.Dice6);

            component.ngOnChanges();

            expect(component['playerMaxHP']).toBe(LIFE_ATTRIBUTE);
            expect(component['attackDice']).toBe(Dice.Dice4);
            expect(component['defenseDice']).toBe(Dice.Dice6);
        });

        it('should fallback to default dice if getDiceAttack returns undefined', () => {
            component.player = mockPlayers[0];

            attributeServiceSpy.getDiceAttack.and.returnValue(undefined);
            attributeServiceSpy.getDiceDefense.and.returnValue(undefined);

            component.ngOnChanges();

            expect(component['attackDice']).toBe(Dice.Dice6);
            expect(component['defenseDice']).toBe(Dice.Dice4);
        });
    });

    describe('playerHp and playerWins getters', () => {
        it('should return correct playerHp and playerWins', () => {
            expect(component['playerHp']).toBe(gameCoordinatorSpy.myPlayer.nLifePoints);
            expect(component['playerWins']).toBe(gameCoordinatorSpy.myPlayer.nWins);
        });
    });

    describe('nActions and nMoves getters', () => {
        it('should return correct nActions', () => {
            expect(component['nActions']).toBe(N_ACTIONS);
        });

        it('should return correct nMoves', () => {
            expect(component['nMoves']).toBe(N_MOVES);
        });
    });

    describe('attackValue and defenseValue getters', () => {


        it('should calculate attackValue and defenseValue without ice malus', () => {
            const baseAttack = 4;
            const baseDefense = 4;

            attributeServiceSpy.getAttackAttribute.and.returnValue(baseAttack);
            attributeServiceSpy.getDefenseAttribute.and.returnValue(baseDefense);

            component.player.position = { x: 1, y: 1 };
            tileServiceSpy.getTileFromPosition.and.returnValue(gameTile(1, 1, TileType.Sky));

            expect(component['attackValue']).toBe(baseAttack);
            expect(component['defenseValue']).toBe(baseDefense);
        });

        it('should calculate attackValue and defenseValue with ice malus', () => {
            const baseAttack = 4;
            const baseDefense = 4;

            attributeServiceSpy.getAttackAttribute.and.returnValue(baseAttack);
            attributeServiceSpy.getDefenseAttribute.and.returnValue(baseDefense);

            component.player.position = { x: 2, y: 3 };
            tileServiceSpy.getTileFromPosition.and.returnValue(
                gameTile(component.player.position.x, component.player.position.y, TileType.Ice)
            );

            expect(component['attackValue']).toBe(baseAttack - ICE_MALUS);
            expect(component['defenseValue']).toBe(baseDefense - ICE_MALUS);
        });

        it('should handle undefined player position', () => {
            const baseAttack = 4;
            const baseDefense = 4;

            attributeServiceSpy.getAttackAttribute.and.returnValue(baseAttack);
            attributeServiceSpy.getDefenseAttribute.and.returnValue(baseDefense);

            component.player.position = undefined;

            expect(component['attackValue']).toBe(baseAttack);
            expect(component['defenseValue']).toBe(baseDefense);
        });

        it('should handle undefined tile', () => {
            const baseAttack = 4;
            const baseDefense = 4;

            attributeServiceSpy.getAttackAttribute.and.returnValue(baseAttack);
            attributeServiceSpy.getDefenseAttribute.and.returnValue(baseDefense);

            component.player.position = { x: 1, y: 1 };
            tileServiceSpy.getTileFromPosition.and.returnValue(undefined);

            expect(component['attackValue']).toBe(baseAttack);
            expect(component['defenseValue']).toBe(baseDefense);
        });
    });
});