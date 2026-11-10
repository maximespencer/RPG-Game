import { Team } from '@common/enums/team.enum';
import { TeamInfo } from '@common/interfaces/team-info.interface';

export function getTeamOfPlayerId(teams: TeamInfo[], playerId: string | null | undefined): TeamInfo | undefined {
    if (!playerId) return undefined;
    return teams.find((team) => team.members.some((player) => player.playerId === playerId));
}

// The server's team names are French wire values: they are shown through the user's language.
export function teamLabelKey(team: Team | undefined): string {
    if (team === Team.TeamA) return 'stats.teamA';
    if (team === Team.TeamB) return 'stats.teamB';
    return team ?? '';
}

