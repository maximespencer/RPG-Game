import { ObjectType } from '@common/enums/object-type.enum';

export const objectDescriptions = {
    [ObjectType.FightSanctuary]: 'Sanctuaire de combat: zone spéciale pour les affrontements dans l’espace.',
    [ObjectType.HealingSanctuary]: 'Sanctuaire de soin: zone spéciale pour restaurer la vie.',
    [ObjectType.Flag]: 'Drapeau spatial: objectif à capturer.',
    [ObjectType.StartingPoint]: 'Point de départ: lieu d’apparition des joueurs.',
    [ObjectType.Shuttle]: 'Vaisseau spatiale : utilisez le sur la tuile d’espace seulement pour vous déplacer au coût de 1 au lieu de 2.',
};