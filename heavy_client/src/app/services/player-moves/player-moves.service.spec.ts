import { TestBed } from '@angular/core/testing';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { MoveType } from '@common/enums/move-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { PlayerMovesService } from './player-moves.service';

describe('PlayerMovesService', () => {
  let service: PlayerMovesService;
  let movementSocket: jasmine.SpyObj<MovementSocketService>;
  let tileService: jasmine.SpyObj<TileService>;
  const groundTile: GameTile = { position: { x: 1, y: 0 }, type: TileType.Moon, items: [] };
  const wallTile: GameTile = { position: { x: 2, y: 0 }, type: TileType.Wall, items: [] };
  const board: GameBoard = { tiles: [groundTile, wallTile] };

  beforeEach(() => {
    movementSocket = jasmine.createSpyObj('MovementSocketService', ['sendMoveIntent', 'sendMoveRequest']);
    tileService = jasmine.createSpyObj('TileService', ['getTileFromPosition', 'hasSanctuary']);
    TestBed.configureTestingModule({
      providers: [
        PlayerMovesService,
        { provide: MovementSocketService, useValue: movementSocket },
        { provide: TileService, useValue: tileService },
      ],
    });
    service = TestBed.inject(PlayerMovesService);
  });

  it('sends only a direction as a normal movement intent', () => {
    const direction = { x: 1, y: 0 };
    service.requestMove('room', direction);
    expect(movementSocket.sendMoveIntent).toHaveBeenCalledWith('room', direction);
  });

  it('maps the positions confirmed by the server to board tiles', () => {
    service.setAccessiblePositions([{ x: 1, y: 0 }]);
    expect(service.getAuthoritativeAccessibleTiles(board)).toEqual([groundTile]);
  });

  it('keeps debug jumps on their dedicated legacy event', () => {
    tileService.getTileFromPosition.and.returnValue(groundTile);
    tileService.hasSanctuary.and.returnValue(false);
    service.handleJump('room', 'tile-1-0', board);
    expect(movementSocket.sendMoveRequest).toHaveBeenCalledWith('room', { x: 1, y: 0 }, MoveType.DebugJump);
  });

  it('does not send a debug jump to an invalid tile', () => {
    tileService.getTileFromPosition.and.returnValue(wallTile);
    service.handleJump('room', 'tile-2-0', board);
    expect(movementSocket.sendMoveRequest).not.toHaveBeenCalled();
  });
});
