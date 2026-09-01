import { VirtualPlayerStrategy } from '@app/interfaces/virtual-player/virtual-player-strategy.interface';
import { AggressiveVirtualPlayerService } from '@app/services/aggressive-virtual-player/aggressive-virtual-player.service';
import { DefensiveVirtualPlayerService } from '@app/services/defensive-virtual-player/defensive-virtual-player.service';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class GameAiService {
    constructor(
        private readonly utilsService: VirtualPlayerUtilitiesService,
        private readonly aggressive: AggressiveVirtualPlayerService,
        private readonly defensive: DefensiveVirtualPlayerService,
    ) {}

    /**
     * Determines what the virtual player should do on its turn.
     *
     * Steps:
     * 1. If the virtual player is inactive or unpositioned -> idle.
     * 2. Select the strategy (aggressive or defensive) based on its profile.
     * 3. Delegate the decision logic to the chosen strategy’s `decide()` method.
     */
    decideVirtualPlayerNextAction(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        if (!virtualPlayer.position || !virtualPlayer.isActive) return this.utilsService.idle();

        let strategy: VirtualPlayerStrategy;

        switch (virtualPlayer.profile) {
            case ProfileType.Aggressive:
                strategy = this.aggressive;
                break;
            case ProfileType.Defensive:
                strategy = this.defensive;
                break;
            default:
                return this.utilsService.idle();
        }

        return strategy.decide(game, virtualPlayer, maxMoves, hasAction);
    }
}
