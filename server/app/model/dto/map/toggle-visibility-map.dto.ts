import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class ToggleVisibilityMapDto {
    @ApiProperty({ required: true })
    @IsString()
    @IsNotEmpty()
    _id: string;

    @ApiProperty({ required: true })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ required: true })
    @IsBoolean()
    @IsNotEmpty()
    isVisible: boolean;
}
