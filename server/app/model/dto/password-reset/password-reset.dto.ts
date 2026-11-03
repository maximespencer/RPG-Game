import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches } from 'class-validator';

export class RequestResetCodeDto {
    @ApiProperty()
    @IsEmail()
    email: string;
}

export class VerifyResetCodeDto {
    @ApiProperty()
    @IsEmail()
    email: string;

    @ApiProperty({ example: '042917' })
    @Matches(/^\d{6}$/)
    code: string;
}

export class ResetPasswordDto {
    @ApiProperty()
    @IsString()
    resetToken: string;

    @ApiProperty()
    @IsString()
    password: string;
}
