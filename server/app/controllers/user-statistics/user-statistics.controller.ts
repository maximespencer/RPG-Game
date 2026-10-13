import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { AuthenticatedRequest } from '@app/interfaces/authenticated-request.interface';
import { UserGameModeStatisticsDto } from '@app/model/dto/user-statistics/user-statistics.dto';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
@UseGuards(SupabaseAuthGuard)
@Controller('users/me/statistics')
export class UserStatisticsController {
    constructor(private readonly userStatisticsService: UserStatisticsService) {}

    @ApiOkResponse({ type: UserGameModeStatisticsDto, isArray: true })
    @Get()
    getStatistics(@Req() request: AuthenticatedRequest): Promise<UserGameModeStatisticsDto[]> {
        return this.userStatisticsService.getStatistics(request.userId);
    }
}
