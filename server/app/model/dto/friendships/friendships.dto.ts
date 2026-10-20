import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsUUID, MinLength } from 'class-validator';

export class CreateFriendRequestDto {
    @ApiProperty({ format: 'uuid' })
    @IsUUID()
    targetUserId: string;
}

export class FriendSearchQueryDto {
    @ApiProperty({ minLength: 2 })
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString()
    @MinLength(2)
    q: string;
}
