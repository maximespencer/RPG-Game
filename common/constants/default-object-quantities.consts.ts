import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectQuantity } from '@common/enums/object-quantity.enum';

export const DEFAULT_OBJECT_QUANTITIES: Record<BoardSize, number> = {
    [BoardSize.Small]: ObjectQuantity.DefaultQuantitySmall,
    [BoardSize.Medium]: ObjectQuantity.DefaultQuantityMedium,
    [BoardSize.Large]: ObjectQuantity.DefaultQuantityLarge,
};