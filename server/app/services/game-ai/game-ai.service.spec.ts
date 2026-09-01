import { AggressiveVirtualPlayerService } from '@app/services/aggressive-virtual-player/aggressive-virtual-player.service';
import { DefensiveVirtualPlayerService } from '@app/services/defensive-virtual-player/defensive-virtual-player.service';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { GameAiService } from './game-ai.service';

describe('GameAiService', () => {
    let service: GameAiService;
    let utilsService: VirtualPlayerUtilitiesService;
    let aggressiveService: AggressiveVirtualPlayerService;
    let defensiveService: DefensiveVirtualPlayerService;

    const mockMaxMoves = 6;
    const mockGame: Game = {} as Game;
    const mockIdleAction = { type: 'idle' };
    const mockAggressiveAction = { type: 'aggressive' };
    const mockDefensiveAction = { type: 'defensive' };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                GameAiService,
                {
                    provide: VirtualPlayerUtilitiesService,
                    useValue: {
                        idle: jest.fn().mockReturnValue(mockIdleAction),
                    },
                },
                {
                    provide: AggressiveVirtualPlayerService,
                    useValue: {
                        decide: jest.fn().mockReturnValue(mockAggressiveAction),
                    },
                },
                {
                    provide: DefensiveVirtualPlayerService,
                    useValue: {
                        decide: jest.fn().mockReturnValue(mockDefensiveAction),
                    },
                },
            ],
        }).compile();

        service = module.get<GameAiService>(GameAiService);
        utilsService = module.get<VirtualPlayerUtilitiesService>(VirtualPlayerUtilitiesService);
        aggressiveService = module.get<AggressiveVirtualPlayerService>(AggressiveVirtualPlayerService);
        defensiveService = module.get<DefensiveVirtualPlayerService>(DefensiveVirtualPlayerService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('decideVirtualPlayerNextAction', () => {
        it('should return idle when virtual player has no position', () => {
            const virtualPlayer: VirtualPlayer = {
                position: null,
                isActive: true,
                profile: ProfileType.Aggressive,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(utilsService.idle).toHaveBeenCalledTimes(1);
            expect(aggressiveService.decide).not.toHaveBeenCalled();
        });

        it('should return idle when virtual player is inactive', () => {
            const virtualPlayer: VirtualPlayer = {
                position: { x: 0, y: 0 },
                isActive: false,
                profile: ProfileType.Defensive,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(utilsService.idle).toHaveBeenCalledTimes(1);
            expect(defensiveService.decide).not.toHaveBeenCalled();
        });

        it('should return idle when both position is null and player is inactive', () => {
            const virtualPlayer: VirtualPlayer = {
                position: null,
                isActive: false,
                profile: ProfileType.Aggressive,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(utilsService.idle).toHaveBeenCalledTimes(1);
            expect(aggressiveService.decide).not.toHaveBeenCalled();
        });

        it('should use aggressive strategy for aggressive profile', () => {
            const virtualPlayer: VirtualPlayer = {
                position: { x: 5, y: 5 },
                isActive: true,
                profile: ProfileType.Aggressive,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockAggressiveAction);
            expect(aggressiveService.decide).toHaveBeenCalledWith(mockGame, virtualPlayer, mockMaxMoves, true);
            expect(aggressiveService.decide).toHaveBeenCalledTimes(1);
            expect(defensiveService.decide).not.toHaveBeenCalled();
            expect(utilsService.idle).not.toHaveBeenCalled();
        });

        it('should use defensive strategy for defensive profile', () => {
            const virtualPlayer: VirtualPlayer = {
                position: { x: 10, y: 10 },
                isActive: true,
                profile: ProfileType.Defensive,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockDefensiveAction);
            expect(defensiveService.decide).toHaveBeenCalledWith(mockGame, virtualPlayer, mockMaxMoves, false);
            expect(defensiveService.decide).toHaveBeenCalledTimes(1);
            expect(aggressiveService.decide).not.toHaveBeenCalled();
            expect(utilsService.idle).not.toHaveBeenCalled();
        });

        it('should return idle for unknown profile type', () => {
            const virtualPlayer: VirtualPlayer = {
                position: { x: 1, y: 1 },
                isActive: true,
                profile: 'UnknownProfile' as ProfileType,
            } as VirtualPlayer;

            const result = service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(utilsService.idle).toHaveBeenCalledTimes(1);
            expect(aggressiveService.decide).not.toHaveBeenCalled();
            expect(defensiveService.decide).not.toHaveBeenCalled();
        });

        it('should pass all parameters correctly to the strategy', () => {
            const virtualPlayer: VirtualPlayer = {
                position: { x: 7, y: 3 },
                isActive: true,
                profile: ProfileType.Aggressive,
            } as VirtualPlayer;
            const maxMoves = 5;
            const hasAction = false;

            service.decideVirtualPlayerNextAction(mockGame, virtualPlayer, maxMoves, hasAction);

            expect(aggressiveService.decide).toHaveBeenCalledWith(
                mockGame,
                virtualPlayer,
                maxMoves,
                hasAction,
            );
        });
    });
});