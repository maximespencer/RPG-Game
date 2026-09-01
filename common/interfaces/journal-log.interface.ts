import { LogType } from '@common/enums/journal-log-type.enum';

export interface JournalLog {
    visibleTo: string[];
    mentionedPlayers: string[];
    content: string;
    time: string;
    messageType: LogType;
}