import { ObjectType } from '@common/enums/object-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';

export const objectItems: ObjectItem[] = Object.values(ObjectType).map(type => ({
    type: type,
}));