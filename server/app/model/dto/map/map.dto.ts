import { MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH } from '@app/constants/length';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { Board } from '@common/interfaces/board.interface';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator';

export class MapDto {

    _id: string;

    @ApiProperty({ required: true, maxLength: 50 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_NAME_LENGTH)
    name: string;

    @ApiProperty({ required: true, maxLength: 150 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_DESCRIPTION_LENGTH)
    description: string;

    @ApiProperty({ enum: BoardSize })
    size: BoardSize;

    @ApiProperty({ enum: GameType, required: true })
    @IsEnum(GameType)
    mode: GameType;

    @ApiProperty({ required: true, example: 'https://example.com/image.png' })
    @IsString()
    @IsUrl()
    image: string;

    state: MapState;

    ownerId: string | null;

    ownerUsername?: string | null;

    @ApiProperty({ required: true })
    @IsString()
    lastModified: string;

    @ApiProperty({ required: true })
    @IsNotEmpty()
    board: Board;

}