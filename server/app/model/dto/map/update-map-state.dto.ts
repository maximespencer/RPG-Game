import { MapState } from '@common/enums/map-state.enum';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export class UpdateMapStateDto {
    @ApiProperty({ enum: MapState, required: true })
    @IsEnum(MapState)
    state: MapState;
}
