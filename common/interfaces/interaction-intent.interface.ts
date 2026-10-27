import { Vec2 } from '@common/interfaces/vec2';

/** A client describes only its target. The server infers the interaction. */
export interface InteractionIntent {
    roomId: string;
    targetPosition: Vec2;
}
