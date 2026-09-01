import { DOUBLE_MULTIPLIER, NORMAL_HEAL_AMOUNT } from '@app/constants/action.service.const';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { ActionService } from './action.service';

describe('ActionService', () => {
  let service: ActionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ActionService,
        {
          provide: RoomsService,
          useValue: {}
        }
      ],
    }).compile();

    service = module.get<ActionService>(ActionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('changeTileType', () => {
    it('should update the tile type at the given position', () => {
      const position: Vec2 = { x: 1, y: 1 };
      const board: GameBoard = {
        tiles: [
          { position: { x: 0, y: 0 }, type: TileType.Wall, items: [], player: undefined },
          { position, type: TileType.ClosedDoor, items: [], player: undefined },
        ],
      };

      service['changeTileType'](position, board, TileType.OpenedDoor);

      const updatedTile = board.tiles.find(tile => tile.position.x === 1 && tile.position.y === 1);
      expect(updatedTile?.type).toBe(TileType.OpenedDoor);
    });
  });

  describe('updateBoard', () => {
    it('should replace the game board with the new board and return it', () => {
      const newBoard: GameBoard = { tiles: [{ position: { x: 1, y: 1 }, type: TileType.Ice, items: [], player: undefined }] };
      const game: Game = {
        roomId: 'abc',
        board: { tiles: [] },
        players: [],
      } as unknown as Game;

      const result = service['updateBoard'](game, newBoard);

      expect(game.board).toBe(newBoard);
      expect(result).toBe(newBoard);
    });
  });

  describe('toggleDoor', () => {
    const position: Vec2 = { x: 2, y: 2 };

    it('should open a closed door', () => {
      const game: Game = {
        board: {
          tiles: [
            { position, type: TileType.ClosedDoor, item: null, player: undefined },
          ],
        },
      } as unknown as Game;

      const updatedBoard = service.toggleDoor(game, position, TileType.ClosedDoor);

      const updatedTile = updatedBoard.tiles.find(tile => tile.position.x === 2 && tile.position.y === 2);
      expect(updatedTile?.type).toBe(TileType.OpenedDoor);
    });

    it('should close an opened door', () => {
      const game: Game = {
        board: {
          tiles: [
            { position, type: TileType.OpenedDoor, item: null, player: undefined },
          ],
        },
      } as unknown as Game;

      const updatedBoard = service.toggleDoor(game, position, TileType.OpenedDoor);

      const updatedTile = updatedBoard.tiles.find(tile => tile.position.x === 2 && tile.position.y === 2);
      expect(updatedTile?.type).toBe(TileType.ClosedDoor);
    });

    it('should call changeTileType and updateBoard correctly', () => {
      const game: Game = {
        board: {
          tiles: [
            { position, type: TileType.ClosedDoor, item: null, player: undefined },
          ],
        },
      } as unknown as Game;

      // We disable the rule here because Jest cannot spy on private methods otherwise.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const spyChange = jest.spyOn(service as any, 'changeTileType');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const spyUpdate = jest.spyOn(service as any, 'updateBoard');


      service.toggleDoor(game, position, TileType.ClosedDoor);

      expect(spyChange).toHaveBeenCalledWith(position, expect.any(Object), TileType.OpenedDoor);
      expect(spyUpdate).toHaveBeenCalledWith(game, expect.any(Object));
    });
  });

  describe('normalHealing', () => {

    const MAX_LIFE = 6;
    const HP_WITH_ROOM = MAX_LIFE - NORMAL_HEAL_AMOUNT;
    const HP_NEAR_MAX = MAX_LIFE - 1;

    it('should heal NORMAL_HEAL_AMOUNT when there is enough room', () => {
      const player = { nLifePoints: HP_WITH_ROOM } as Player;

      const result = service.normalHealing(player, MAX_LIFE);

      const expected = HP_WITH_ROOM + NORMAL_HEAL_AMOUNT;
      expect(result).toBe(expected);
    });

    it('should heal only up to maxLifePoints when healing would exceed max', () => {
      const player = { nLifePoints: HP_NEAR_MAX } as Player;

      const result = service.normalHealing(player, MAX_LIFE);

      expect(result).toBe(MAX_LIFE);
    });
  });

  describe('doubleOrNothingHealing', () => {

    const maximumLife = 6;
    const lifeJustBeforeNormalHealMax = maximumLife - NORMAL_HEAL_AMOUNT;
    const lifeOneBelowMaximum = maximumLife - 1;

    beforeEach(() => {
      jest.spyOn(Math, 'random');
    });

    afterEach(() => {
      (Math.random as jest.Mock).mockRestore();
    });

    it('should return current life when losing the double or nothing roll', () => {
      (Math.random as jest.Mock).mockReturnValue(0);

      const player = { nLifePoints: lifeJustBeforeNormalHealMax } as Player;

      const result = service.doubleOrNothingHealing(player, maximumLife);

      expect(result).toBe(lifeJustBeforeNormalHealMax);
    });

    it('should clamp the result to the maximum life when doubled healing exceeds the limit', () => {
      (Math.random as jest.Mock).mockReturnValue(1);

      const player = { nLifePoints: lifeJustBeforeNormalHealMax } as Player;

      const normalHealResult = service.normalHealing(player, maximumLife);

      const doubledLifeBeforeClamp =
        lifeJustBeforeNormalHealMax +
        (normalHealResult - lifeJustBeforeNormalHealMax) *
        DOUBLE_MULTIPLIER;

      expect(doubledLifeBeforeClamp).toBeGreaterThan(maximumLife);

      const result = service.doubleOrNothingHealing(player, maximumLife);

      expect(result).toBe(maximumLife);
    });

    it('should return doubled life points when the doubled value does not exceed the maximum', () => {
      (Math.random as jest.Mock).mockReturnValue(1);

      const player = { nLifePoints: lifeJustBeforeNormalHealMax } as Player;

      jest.spyOn(service, 'normalHealing').mockReturnValue(lifeOneBelowMaximum);

      const expected =
        lifeJustBeforeNormalHealMax +
        (lifeOneBelowMaximum - lifeJustBeforeNormalHealMax) *
        DOUBLE_MULTIPLIER;

      const result = service.doubleOrNothingHealing(player, maximumLife);

      expect(result).toBe(expected);
    });
  });
});