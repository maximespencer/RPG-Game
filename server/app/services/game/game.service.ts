import { SECOND_TURN, THIRD_TURN } from '@app/constants/sanctuary-turn-counts.const';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { SanctuaryData } from '@common/interfaces/sanctuary-data.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';


const ORDER_CHANCE = 0.5;

@Injectable()
export class GameService {
    constructor(
        private readonly roomsService: RoomsService,
    ) {}

    /**
     * Initialisez game by placing players on starting points,
     * removing unused starting points and
     * ordering players
     * @returns the positions of the starting points nobody got, kept for drop-ins
     */
    initGame(players: Player[], board: GameBoard): Vec2[] {

        const startingPoints: GameTile[] = this.findAllStartingPoints(board);
        this.placePlayersOnStartingPoints(players, startingPoints);
        const freeStartingPoints = startingPoints.filter(tile => !tile.player).map(tile => structuredClone(tile.position));
        this.removeUnusedStartingPoints(startingPoints);

        this.orderPlayers(players);
        return freeStartingPoints;
    }

    /**
     * Gives a leaving player's starting point back to the pool used by drop-ins
     */
    releaseStartingPoint(game: Game, player: Player): void {
        if (!player.initPosition) return;
        game.freeStartingPoints ??= [];
        const isAlreadyFree = game.freeStartingPoints.some(position => this.isSamePosition(position, player.initPosition));
        if (!isAlreadyFree) game.freeStartingPoints.push(structuredClone(player.initPosition));
    }

    /**
     * Places a player joining a started game: on an unused starting point, which becomes theirs,
     * or on the nearest free tile when someone is standing on it.
     * @returns false when the board has no free tile left
     */
    placeDroppedInPlayer(game: Game, player: Player): boolean {
        const freePoints = game.freeStartingPoints ?? [];
        const startIndex = Math.floor(Math.random() * freePoints.length);
        const startingPoint = freePoints[startIndex];
        const origin = startingPoint ?? this.findBoardCenter(game.board);

        const originTile = this.findTileFromPosition(origin, game.board);
        const isOriginFree = !!originTile && !originTile.player && originTile.items.length === 0;
        const tile = isOriginFree ? originTile : this.findNearestFreeTile(origin, game.board, game.roomId);
        if (!tile) return false;

        if (startingPoint) {
            freePoints.splice(startIndex, 1);
            if (originTile && !this.tileHasitem(ObjectType.StartingPoint, originTile)) originTile.items.push({ type: ObjectType.StartingPoint });
        }

        player.initPosition = structuredClone(startingPoint ?? tile.position);
        player.position = structuredClone(tile.position);
        tile.player = player;
        return true;
    }

    /**
     * Puts a CTF drop-in in the smaller team; a returning player is still in theirs.
     */
    assignTeam(game: Game, player: Player): void {
        if (game.gameMode !== GameType.Ctf || !game.teams?.length) return;
        if (game.teams.some(team => team.members.includes(player))) return;
        const isActiveMember = (member: Player) => member.isActive;
        const smallerTeam = game.teams.reduce((smallest, team) =>
            team.members.filter(isActiveMember).length < smallest.members.filter(isActiveMember).length ? team : smallest);
        smallerTeam.members.push(player);
    }

    updatePosition(game: Game, newPosition: Vec2) {
        const currPlayer: Player = game.currPlayer;

        this.clearTile(currPlayer.position, game.board);
        this.updateCurrPlayerPosition(currPlayer, newPosition, game);
        this.addPlayerOnTile(newPosition, game.board, currPlayer);
    }

    handleMoveRide(game: Game, newPosition: Vec2) {
        const currPlayer: Player = game.currPlayer;
        const shuttleItem: ObjectItem = {
            type: ObjectType.Shuttle,
        };
        this.clearTile(currPlayer.position, game.board, ObjectType.Shuttle);
        this.addItemOnTile(newPosition, game.board, shuttleItem);

        this.updatePosition(game, newPosition);
    }

    isPlayerOnIce(player: Player, board: GameBoard): boolean {
        if (!player.position) return false;

        const tile = this.findTileFromPosition(player.position, board);
        if (!tile) return false;

        return tile.type === TileType.Ice;
    }

    findTileFromPosition(position: Vec2, board: GameBoard): GameTile {
        return board.tiles.find(tile => tile.position.x === position.x && tile.position.y === position.y);
    }

    /**
     * Finds the nearest free tile from a starting position using BFS search.
     */

    findNearestFreeTile(startPos: Vec2, board: GameBoard, roomId: string): GameTile | undefined {
        const directions = Object.values(DIRECTIONS);
        const visited = new Set<string>();
        const queue: Vec2[] = [startPos];

        while (queue.length > 0) {
            const current = queue.shift();
            if (!current) continue;

            const tile = this.findTileFromPosition(current, board);
            if (tile && this.isValidFlagDropTile(tile)) {
                return tile;
            }


            for (const dir of directions) {
                const next = { x: current.x + dir.x, y: current.y + dir.y };
                const key = `${next.x},${next.y}`;

                if (!visited.has(key) && this.isPositionInsideBoard(next, roomId)) {
                    visited.add(key);
                    queue.push(next);
                }
            }
        }
        return undefined;
    }

    dividePlayers(players: Player[]): TeamInfo[] {
        const shuffledPlayers = [...players];
        this.randomizeArray(shuffledPlayers);

        const teamAPlayers: Player[] = [];
        const teamBPlayers: Player[] = [];

        for (const player of shuffledPlayers) {
            if (Math.random() < ORDER_CHANCE) {
                teamAPlayers.push(player);
            } else {
                teamBPlayers.push(player);
            }
        }

        const difference = teamAPlayers.length - teamBPlayers.length;
        if (Math.abs(difference) > 1) {
            const largerTeam = difference > 0 ? teamAPlayers : teamBPlayers;
            const smallerTeam = difference > 0 ? teamBPlayers : teamAPlayers;
            while (Math.abs(largerTeam.length - smallerTeam.length) > 1) {
                smallerTeam.push(largerTeam.pop());
            }
        }

        const teams: TeamInfo[] = [
            { name: Team.TeamA, members: teamAPlayers },
            { name: Team.TeamB, members: teamBPlayers },
        ];

        return teams;
    }

    dropFlag(game: Game, player: Player) {
        if (game.gameMode !== GameType.Ctf || !player.hasFlag) return;
        const gamePlayer = this.roomsService.findPlayer(game, player.character.characterName);
        if (gamePlayer) gamePlayer.hasFlag = false;
        const board = game.board;
        const tile = this.findTileFromPosition(player.position, board);
        if (!tile) return null;

        tile.player = null;

        if (this.isValidFlagDropTile(tile)) {
            tile.items.push({ type: ObjectType.Flag });
            return tile;
        }
        const nearest = this.findNearestFreeTile(tile.position, board, game.roomId);
        if (nearest) {
            nearest.items.push({ type: ObjectType.Flag });
            return nearest;
        }
        return null;
    }

    removePlayerFromBoard(player: Player, game: Game) {
        player.isActive = false;
        this.clearTile(player.position, game.board);
        this.clearInitTile(player, game.board);
    }

    private isValidFlagDropTile(tile: GameTile): boolean {
        if (!tile) return false;
        const isTerrain = tile.type === TileType.Moon || tile.type === TileType.Ice || tile.type === TileType.Sky;
        if (!isTerrain) return false;
        if (tile.player) return false;
        if (tile.items.length > 0) return false;
        return true;
    }

    /**
     * Checks if a position is inside the board.
     */
    private isPositionInsideBoard(pos: Vec2, roomId: string): boolean {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game || !game.board) return false;

        const size = game.boardSize;
        return pos.x >= 0 && pos.y >= 0 && pos.x < size && pos.y < size;
    }

    private updateCurrPlayerPosition(player: Player, newPosition: Vec2, game: Game) {
        player.position = newPosition;
        const playerInList = this.roomsService.findPlayer(game, player.character.characterName);
        if (playerInList) {
            playerInList.position = newPosition;
        }
    }

    private addPlayerOnTile(position: Vec2, board: GameBoard, player: Player) {
        const newTile: GameTile = this.findTileFromPosition(position, board);
        newTile.player = player;
    }
    private addItemOnTile(position: Vec2, board: GameBoard, item: ObjectItem) {
        const newTile: GameTile = this.findTileFromPosition(position, board);
        newTile.items.push(item);
    }
    /**
     * Orders players according to speed, random if same speed
     */
    private orderPlayers(players: Player[]): void {
        players.sort((player1, player2) => {

            const player1Speed: boolean = player1.character.bonusPlus2 === AttributeEnum.Speed ? true : false;
            const player2Speed: boolean = player2.character.bonusPlus2 === AttributeEnum.Speed ? true : false;

            const speedDifference = (+player2Speed - +player1Speed);

            if (speedDifference !== 0) {
                return speedDifference;
            }

            return Math.random() - ORDER_CHANCE;
        });
    }

    /**
     * Finds all tiles with a starting point
     */
    private findAllStartingPoints(board: GameBoard): GameTile[] {
        return board.tiles.filter(tile => {
            return tile.items.some(item => item.type === ObjectType.StartingPoint);
        });
    }

    /**
     * Places players on tiles with starting points
     */
    private placePlayersOnStartingPoints(players: Player[], startingPoints: GameTile[]): void {
        this.randomizeArray(startingPoints);
        this.randomizeArray(players);

        // number of players is always smaller than number of starting points
        for (let i = 0; i < players.length; i++) {
            startingPoints[i].player = players[i];
            players[i].position = structuredClone(startingPoints[i].position);
            players[i].initPosition = structuredClone(startingPoints[i].position);
        }
    }

    /**
     * Removes starting point objets if no player on the tile
     */
    private removeUnusedStartingPoints(startingPoints: GameTile[]): void {
        for (const tile of startingPoints) {
            if (!tile.player) {
                const starting = tile.items.find((item) => item.type === ObjectType.StartingPoint);
                if (starting) {
                    tile.items = tile.items.filter(item => item.type !== ObjectType.StartingPoint);
                }
            }
        }
    }

    /**
     * Randomizes order of elements in an array
     */
    private randomizeArray<T>(array: T[]) {
        let currIndex = array.length;
        let index: number;

        while (currIndex !== 0) {
            index = Math.floor(Math.random() * currIndex);
            currIndex--;

            [array[currIndex], array[index]] = [
                array[index],
                array[currIndex],
            ];
        }
    }

    private isSamePosition(first: Vec2, second: Vec2): boolean {
        return first.x === second.x && first.y === second.y;
    }

    private findBoardCenter(board: GameBoard): Vec2 {
        const center = Math.floor(Math.sqrt(board.tiles.length) / 2);
        return { x: center, y: center };
    }

    private clearInitTile(player: Player, board: GameBoard) {
        if (!player.initPosition) return;

        const tile = this.findTileFromPosition(player.initPosition, board);
        if (!tile || !Array.isArray(tile.items) || tile.items.length === 0) {
            return;
        }

        const index = tile.items.findIndex(item => item.type === ObjectType.StartingPoint);
        if (index === -1) return;

        tile.items.splice(index, 1);
    }

    private clearTile(position: Vec2, board: GameBoard, itemToRemove: ObjectType = null) {
        const tile = this.findTileFromPosition(position, board);
        if (!tile) return;

        tile.player = null;

        const foundItem = tile.items.find(item => item.type === itemToRemove);
        if (foundItem) tile.items.splice(tile.items.indexOf(foundItem), 1);
    }

    tileHasitem(itemType: ObjectType, tile: GameTile): boolean {
        return tile.items.some(item => item.type === itemType);
    }

    checkSanctuaryStates(game: Game, player: Player): Record<string, SanctuaryData> {

        for (const sanctuaryId of Object.keys(game.sanctuaryStates)) {
            const sanctuary = game.sanctuaryStates[sanctuaryId];

            if (sanctuary.active && sanctuary.player === player) {
                sanctuary.activeRounds++;
            }
            // after 2 turns of THIS player, effect is done
            if (sanctuary.activeRounds === SECOND_TURN) {
                sanctuary.combatBonus = undefined;
            }
            // on the 3d round, sanctuary re-activates for other players
            if (sanctuary.activeRounds === THIRD_TURN) {
                sanctuary.active = false;
                sanctuary.activeRounds = 0;
                sanctuary.player = {} as Player;
            }
        }

        return game.sanctuaryStates;
    }
    resetSanctuariesForPlayer(game: Game, player: Player): void {
        for (const sanctuaryState of Object.values(game.sanctuaryStates)) {
            if (sanctuaryState.player.playerId === player.playerId && sanctuaryState.active) {
                sanctuaryState.active = false;
                sanctuaryState.activeRounds = 0;
                sanctuaryState.player = {} as Player;
                sanctuaryState.combatBonus = undefined;
            }
        }
    }
    getPlayerCombatBonus(game: Game, player: CombatPlayer): number {
        if (!game?.sanctuaryStates) return 0;

        const owner = Object.values(game.sanctuaryStates).find(
            (state) =>
                state.player.playerId === player.player.playerId &&
                state.active
        );

        return owner ? owner.combatBonus : 0;
    }
}
