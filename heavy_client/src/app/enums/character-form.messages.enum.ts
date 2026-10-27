// Values are translation keys (see assets/i18n/*.json), not display text - resolved via the
// `translate` pipe at the display site, same principle as AuthMessages/AlertMessage.
export enum CharacterFormMessages {
    AttributesRequired = 'character.attributesRequired',
    AvatarRequired = 'character.avatarRequired',
    AvatarTaken = 'character.avatarTaken',
    MissingGameId = 'character.missingGameId',
    SavingSucess = 'character.savingSuccess',
    CreationInProgress = 'character.creationInProgress',
    EntryFeeInvalid = 'character.entryFeeInvalid',
    EntryFeeTooHigh = 'character.entryFeeTooHigh',
}
