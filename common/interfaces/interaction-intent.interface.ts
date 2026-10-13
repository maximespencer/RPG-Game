import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { Vec2 } from '@common/interfaces/vec2';

/** A client describes only its target and optional choice. The server infers the interaction. */
export interface InteractionIntent {
    roomId: string;
    targetPosition: Vec2;
    sanctuaryMode?: SanctuaryMode;
}
