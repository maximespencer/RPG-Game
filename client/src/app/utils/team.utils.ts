import { TeamInfo } from '@common/interfaces/team-info.interface';

export function getTeamOfPlayer(teams: TeamInfo[], playerName: string | null | undefined) {
    for (const team of teams) {
      if (team.members.some(player => player.character.characterName === playerName)) {
        return team.name;
      }
    }
    return undefined;
}

