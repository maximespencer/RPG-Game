import { ObjectType } from '@common/enums/object-type.enum';
import { DragItem } from '@common/interfaces/drag-item.interface';

export interface ObjectItem extends DragItem {
    type: ObjectType,
}