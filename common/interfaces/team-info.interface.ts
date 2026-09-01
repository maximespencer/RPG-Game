import { Team } from "../enums/team.enum"
import { Player } from "../interfaces/player.interface"

export interface TeamInfo {
  name: Team,
  members: Player[]
}