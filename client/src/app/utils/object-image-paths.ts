import { ObjectType } from '@common/enums/object-type.enum';

export const OBJECT_IMAGES_PATHS: Record<ObjectType, string> = {
    [ObjectType.FightSanctuary]: './assets/objects/combat.png',
    [ObjectType.HealingSanctuary]: './assets/objects/heal.png',
    [ObjectType.Flag]: './assets/objects/flag.png',
    [ObjectType.StartingPoint]: './assets/objects/starting-point.png',
    [ObjectType.Shuttle]: './assets/objects/shuttle.png',
};