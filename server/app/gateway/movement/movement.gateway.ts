import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { TILE_COST_RIDE, TILES_COST } from '@common/constants/tile-cost-consts';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { GameType } from '@common/enums/game-type.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class MovementGateway {
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly roomsService: RoomsService,
        private readonly gameService: GameService,
        private readonly eventEmitter: EventEmitter2,
        private readonly userStatisticsService: UserStatisticsService,
    ) {}

    @SubscribeMessage(MovementEvents.GetMovementState)
    handleGetMovementState(@ConnectedSocket() client: Socket, @MessageBody() roomId: string) {
        const game = this.getAuthorizedGame(client, roomId);
        if (game) this.emitMovementState(game, client);
    }

    @SubscribeMessage(MovementEvents.MoveIntent)
    async handleMoveIntent(@ConnectedSocket() client: Socket, @MessageBody() data: { roomId: string; direction: Vec2 }) {
        const game = this.getAuthorizedGame(client, data.roomId);
        if (!game) return;
        const player = game.currPlayer;

        if (!this.isUnitDirection(data.direction)) return this.rejectMove(client, 'Direction invalide.');
        const { x, y } = data.direction;

        const requestedPosition = { x: player.position.x + x, y: player.position.y + y };
        const requestedTile = this.gameService.findTileFromPosition(requestedPosition, game.board);
        if (!this.isWalkable(requestedTile)) return this.rejectMove(client, 'Case inaccessible.');

        const currentTile = this.gameService.findTileFromPosition(player.position, game.board);
        const isRiding = currentTile?.items.some((item) => item.type === ObjectType.Shuttle) ?? false;
        const cost = (isRiding ? TILE_COST_RIDE : TILES_COST)[requestedTile.type];
        const remaining = (game.movesRemaining ?? 0) + (game.bonusMovesRemaining ?? 0);
        if (!Number.isFinite(cost) || cost > remaining) {
            return this.rejectMove(client, 'Mouvements insuffisants.');
        }

        let destination = requestedPosition;
        let moveType = MoveType.ArrowMove;
        if (requestedTile.type === TileType.Teleportation) {
            const linkedTile = game.board.tiles.find(
                (tile) =>
                    tile.teleportationData?.sharedId === requestedTile.teleportationData?.sharedId &&
                    (tile.position.x !== requestedTile.position.x || tile.position.y !== requestedTile.position.y),
            );
            if (!this.isWalkable(linkedTile)) return this.rejectMove(client, 'Téléporteur bloqué.');
            destination = linkedTile.position;
            moveType = MoveType.Teleportation;
        }

        this.consumeMovementPoints(game, cost);
        if (isRiding) moveType = MoveType.Riding;
        await this.applyAuthorizedMove(game, destination, moveType, isRiding);
        this.emitMovementState(game);
    }

    @SubscribeMessage(MovementEvents.PlayerMoved)
    async handleMoveRequest(@MessageBody() data: { roomId: string; newPosition: Vec2; moveType: MoveType }, @ConnectedSocket() client: Socket) {
        const { roomId, newPosition, moveType } = data;
        const game = this.roomsService.findGameByRoomId(roomId);

        if (!game || !game.isDebug || moveType !== MoveType.DebugJump || game.currPlayer.socketId !== client.id || game.currPlayer.isFrozen) return;
        this.takeFlag(game, roomId, newPosition);
        this.gameService.updatePosition(game, newPosition);

        const board: GameBoard = game.board;
        this.server.to(roomId).emit(MovementEvents.CurrPlayerMoved, { roomId, board, newPosition, moveType });
        this.eventEmitter.emit(GameStatsEvents.TileVisited, roomId, newPosition, game.currPlayer.playerId);

        await this.handleCtfVictoryCheck(game);
    }

    private async applyAuthorizedMove(game: Game, newPosition: Vec2, moveType: MoveType, isRiding = false) {
        this.takeFlag(game, game.roomId, newPosition);
        if (isRiding) this.gameService.handleMoveRide(game, newPosition);
        else this.gameService.updatePosition(game, newPosition);
        this.server.to(game.roomId).emit(MovementEvents.CurrPlayerMoved, {
            roomId: game.roomId,
            board: game.board,
            newPosition,
            moveType,
        });
        this.eventEmitter.emit(GameStatsEvents.TileVisited, game.roomId, newPosition, game.currPlayer.playerId);
        if (moveType === MoveType.Teleportation) {
            const startPosition = this.findTeleportationPairCoords(game.board, newPosition);
            this.eventEmitter.emit(GameStatsEvents.Teleportation, game.roomId);
            this.server.to(game.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [game.currPlayer.character.characterName],
                type: LogType.Teleportation,
                globalType: LogType.ActionLog,
                data: [this.formatBoardCoords(game, startPosition), this.formatBoardCoords(game, newPosition)],
            });
        }
        await this.handleCtfVictoryCheck(game);
    }

    private getAuthorizedGame(client: Socket, roomId: string): Game | null {
        const game = this.roomsService.findGameByRoomId(roomId);
        const player = game?.currPlayer;
        if (game && player?.socketId === client.id && !player.isFrozen && player.position) return game;
        this.rejectMove(client, 'Déplacement non autorisé.');
        return null;
    }

    private isUnitDirection(direction: Vec2 | undefined): boolean {
        return !!direction && Number.isInteger(direction.x) && Number.isInteger(direction.y) && Math.abs(direction.x) + Math.abs(direction.y) === 1;
    }

    private emitMovementState(game: Game, client?: Socket): void {
        const payload = {
            roomId: game.roomId,
            playerId: game.currPlayer.playerId,
            movesRemaining: (game.movesRemaining ?? 0) + (game.bonusMovesRemaining ?? 0),
            baseMovesRemaining: game.movesRemaining ?? 0,
            bonusMovesRemaining: game.bonusMovesRemaining ?? 0,
            accessiblePositions: this.computeAccessiblePositions(game),
            board: game.board,
        };
        if (client) client.emit(MovementEvents.MovementState, payload);
        else this.server.to(game.roomId).emit(MovementEvents.MovementState, payload);
    }

    // Dijkstra-style reachability includes tile costs and paired teleporters.
    // eslint-disable-next-line complexity
    private computeAccessiblePositions(game: Game): Vec2[] {
        const start = game.currPlayer.position;
        if (!start) return [];
        const currentTile = this.gameService.findTileFromPosition(start, game.board);
        const isRiding = currentTile?.items.some((item) => item.type === ObjectType.Shuttle) ?? false;
        const costs = isRiding ? TILE_COST_RIDE : TILES_COST;
        const maxCost = (game.movesRemaining ?? 0) + (game.bonusMovesRemaining ?? 0);
        const distances = new Map<string, number>([[this.positionKey(start), 0]]);
        const pending: Vec2[] = [start];
        const reachable = new Map<string, Vec2>();

        while (pending.length > 0) {
            const current = pending.shift();
            const baseCost = distances.get(this.positionKey(current));
            if (baseCost === undefined) continue;
            for (const direction of [
                { x: 1, y: 0 },
                { x: -1, y: 0 },
                { x: 0, y: 1 },
                { x: 0, y: -1 },
            ]) {
                const neighborPosition = { x: current.x + direction.x, y: current.y + direction.y };
                const neighbor = this.gameService.findTileFromPosition(neighborPosition, game.board);
                if (!this.isWalkable(neighbor)) continue;
                const cost = baseCost + costs[neighbor.type];
                if (!Number.isFinite(cost) || cost > maxCost) continue;

                reachable.set(this.positionKey(neighbor.position), neighbor.position);
                const destination = neighbor.type === TileType.Teleportation ? this.findTeleportDestination(neighbor, game) : neighbor;
                if (!this.isWalkable(destination)) continue;
                reachable.set(this.positionKey(destination.position), destination.position);
                const key = this.positionKey(destination.position);
                if ((distances.get(key) ?? Number.POSITIVE_INFINITY) <= cost) continue;
                distances.set(key, cost);
                pending.push(destination.position);
            }
        }
        return [...reachable.values()];
    }

    private findTeleportDestination(tile: GameTile, game: Game): GameTile | undefined {
        if (tile.type !== TileType.Teleportation) return tile;
        return game.board.tiles.find(
            (candidate) =>
                candidate.teleportationData?.sharedId === tile.teleportationData?.sharedId &&
                (candidate.position.x !== tile.position.x || candidate.position.y !== tile.position.y),
        );
    }

    private positionKey(position: Vec2): string {
        return `${position.x},${position.y}`;
    }

    private isWalkable(tile: GameTile | undefined): boolean {
        if (
            !tile ||
            tile.player ||
            tile.items.some((item) => item.type === ObjectType.Shuttle)
        )
            return false;
        return tile.type !== TileType.Wall && tile.type !== TileType.ClosedDoor;
    }

    private rejectMove(client: Socket, message: string) {
        client.emit(MovementEvents.MovementRejected, { message });
    }

    private consumeMovementPoints(game: Game, cost: number) {
        const bonus = game.bonusMovesRemaining ?? 0;
        const bonusUsed = Math.min(bonus, cost);
        game.bonusMovesRemaining = bonus - bonusUsed;
        game.movesRemaining = Math.max(0, (game.movesRemaining ?? 0) - (cost - bonusUsed));
    }

    @OnEvent(ActionEvents.UnboardSpaceShip)
    async handleUnboardRequest(@MessageBody() data: { roomId: string; newPosition: Vec2; moveType: MoveType }) {
        const { roomId, newPosition, moveType } = data;
        const game = this.roomsService.findGameByRoomId(roomId);

        if (!game) return;
        this.takeFlag(game, roomId, newPosition);

        this.gameService.updatePosition(game, newPosition);
        const board: GameBoard = game.board;
        this.server.to(roomId).emit(ActionEvents.UnboardedSpaceship, { board, newPosition, moveType });

        //checks if we unboard on a teleportation tile, send teleportation event
        const unboardingTile = this.gameService.findTileFromPosition(newPosition, game.board);
        const linkedTile = game.board.tiles.find(
            (tile) =>
                tile.teleportationData?.sharedId === unboardingTile?.teleportationData?.sharedId &&
                (tile.position.x !== newPosition.x || tile.position.y !== newPosition.y),
        );
        if (unboardingTile?.type === TileType.Teleportation && linkedTile) {
            await this.applyAuthorizedMove(game, linkedTile.position, MoveType.Teleportation);
        }

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: LogType.SpaceshipDisembark,
            globalType: LogType.ActionLog,
        });
    }

    private takeFlag(game: Game, roomId: string, newPosition: Vec2) {
        if (game.gameMode !== GameType.Ctf) return;
        const flagTile = game.board.tiles.find((tileElement) => tileElement.items.some((item) => item.type === ObjectType.Flag));

        const onFlag = flagTile && flagTile.position.x === newPosition.x && flagTile.position.y === newPosition.y;
        if (!onFlag) return;
        const flag = flagTile.items.find((item) => item.type === ObjectType.Flag);
        if (flag) flagTile.items.splice(flagTile.items.indexOf(flag));

        game.currPlayer.hasFlag = true;
        const playerHasFlag = this.roomsService.findPlayer(game, game.currPlayer.character.characterName);
        if (playerHasFlag) playerHasFlag.hasFlag = true;

        this.eventEmitter.emit(GameStatsEvents.FlagHolder, roomId, game.currPlayer.playerId);
        this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);

        this.server.to(roomId).emit(MovementEvents.TakeFlag, game.currPlayer);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: LogType.FlagPickedUp,
            globalType: LogType.GameLog,
        });
    }

    private async handleCtfVictoryCheck(game: Game): Promise<void> {
        if (game.gameMode !== GameType.Ctf || !game.currPlayer.hasFlag) return;

        const { position, initPosition } = game.currPlayer;

        const reachedStart = position.x === initPosition.x && position.y === initPosition.y;

        if (reachedStart) {
            const winningTeam = game.teams?.find((team) => team.members.some((player) => player.playerId === game.currPlayer.playerId));
            if (!winningTeam) return;

            await this.userStatisticsService.completeGame(
                game,
                winningTeam.members.map((player) => player.playerId),
            );

            // The end-of-game duration (3.5.5.2) runs until now.
            this.eventEmitter.emit(GameStatsEvents.GameEndedTime, game.roomId, new Date());
            this.server.to(game.roomId).emit(GameEvents.GameOverCTF, game.currPlayer);
            this.roomsService.deleteGame(game.roomId);

            this.server.to(game.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: ['all'],
                type: LogType.GameEnd,
                globalType: LogType.GameLog,
                data: [this.getActivePlayersName(game)],
            });
        }
    }

    private findTeleportationPairCoords(board: GameBoard, position: Vec2): Vec2 | undefined {
        const firstTile = board.tiles.find((tile) => tile.position.x === position.x && tile.position.y === position.y);
        if (!firstTile || !firstTile.teleportationData) return;
        const sharedId = firstTile.teleportationData.sharedId;
        const otherTile = board.tiles.find(
            (tile) =>
                tile.teleportationData?.sharedId === sharedId &&
                (tile.position.x !== firstTile.position.x || tile.position.y !== firstTile.position.y),
        );

        return otherTile?.position;
    }

    /** Formats coords to start at 1,1 instead of 0,0 for easier readability */
    private formatBoardCoords(game: Game, position: Vec2): string {
        if (!position) return '(erreur)';
        const posX = position.x + 1;
        const posY = game.boardSize - position.y;
        return `(${posX}, ${posY})`;
    }

    private getActivePlayersName(game: Game): string {
        return game.players
            .filter((player) => player.isActive)
            .map((player) => player.character.characterName)
            .join(', ');
    }
}
