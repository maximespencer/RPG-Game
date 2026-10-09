// Values are translation keys (see assets/i18n/*.json), not display text - resolved via the
// `translate` pipe at the display site, same principle as AuthMessages/AlertMessage.
export enum CharacterFormMessages {
    NameRequired = 'character.nameRequired',
    AttributesRequired = 'character.attributesRequired',
    AvatarRequired = 'character.avatarRequired',
    AvatarTaken = 'character.avatarTaken',
    MissingGameId = 'character.missingGameId',
    SavingSucess = 'character.savingSuccess',
    NameTooShort = 'character.nameTooShort',
    NameTooLong = 'character.nameTooLong',
    NameInvalidChars = 'character.nameInvalidChars',
    NameOnlyNumbers = 'character.nameOnlyNumbers',
    NameInvalidKeyword = 'character.nameInvalidKeyword',
    CreationInProgress = 'character.creationInProgress',
}
