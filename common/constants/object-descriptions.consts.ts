import { ObjectType } from '@common/enums/object-type.enum';

// Values are translation keys (see heavy_client/src/assets/i18n/*.json), not display text -
// consumers apply the `translate` pipe at the display site (e.g. a matTooltip binding).
export const objectDescriptions = {
    [ObjectType.Flag]: 'editor.objectDescriptionFlag',
    [ObjectType.StartingPoint]: 'editor.objectDescriptionStartingPoint',
    [ObjectType.Shuttle]: 'editor.objectDescriptionShuttle',
};
