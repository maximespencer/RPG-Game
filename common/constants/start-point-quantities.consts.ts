import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectQuantity } from '@common/enums/object-quantity.enum';

export const STARTING_POINT_QUANTITIES: Record<BoardSize, number> = {
    [BoardSize.Small]: ObjectQuantity.StartingPointQuantitySmall,
    [BoardSize.Medium]: ObjectQuantity.StartingPointQuantityMedium,
    [BoardSize.Large]: ObjectQuantity.StartingPointQuantityLarge,
};