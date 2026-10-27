import { UserId } from '@app/decorators/user-id.decorator';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { FriendProfileSummaryDto, FriendSearchResultDto } from '@app/model/dto/friendships/friend-profile.dto';
import { FriendRequestSummaryDto, FriendsSnapshotDto } from '@app/model/dto/friendships/friend-request.dto';
import { CreateFriendRequestDto, FriendSearchQueryDto } from '@app/model/dto/friendships/friendships.dto';
import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { FriendProfileSummary, FriendRequestSummary, FriendSearchResult, FriendsSnapshot } from '@common/interfaces/friends/friends.interface';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiNoContentResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
@UseGuards(SupabaseAuthGuard)
@Controller('friends')
export class FriendshipsController {
    constructor(private readonly friendshipsService: FriendshipsService) {}

    @ApiOkResponse({ type: FriendsSnapshotDto })
    @Get()
    getSnapshot(@UserId() userId: string): Promise<FriendsSnapshot> {
        return this.friendshipsService.getSnapshot(userId);
    }

    @ApiOkResponse({ type: FriendSearchResultDto, isArray: true })
    @Get('search')
    searchProfiles(@UserId() userId: string, @Query() query: FriendSearchQueryDto): Promise<FriendSearchResult[]> {
        return this.friendshipsService.searchProfiles(userId, query.q);
    }

    @ApiCreatedResponse({ type: FriendRequestSummaryDto })
    @ApiNotFoundResponse({ description: 'Profil cible introuvable' })
    @ApiConflictResponse({ description: 'Demande existante ou utilisateurs déjà amis' })
    @Post('requests')
    sendRequest(@UserId() userId: string, @Body() body: CreateFriendRequestDto): Promise<FriendRequestSummary> {
        return this.friendshipsService.sendRequest(userId, body.targetUserId);
    }

    @ApiOkResponse({ type: FriendProfileSummaryDto })
    @ApiNotFoundResponse({ description: 'Demande introuvable ou déjà traitée' })
    @Patch('requests/:requestId/accept')
    acceptRequest(@UserId() userId: string, @Param('requestId', new ParseUUIDPipe()) requestId: string): Promise<FriendProfileSummary> {
        return this.friendshipsService.acceptRequest(userId, requestId);
    }

    @ApiNoContentResponse()
    @ApiNotFoundResponse({ description: 'Demande introuvable ou déjà traitée' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Patch('requests/:requestId/reject')
    rejectRequest(@UserId() userId: string, @Param('requestId', new ParseUUIDPipe()) requestId: string): Promise<void> {
        return this.friendshipsService.rejectRequest(userId, requestId);
    }

    @ApiNoContentResponse()
    @ApiNotFoundResponse({ description: 'Demande introuvable ou déjà traitée' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete('requests/:requestId')
    cancelRequest(@UserId() userId: string, @Param('requestId', new ParseUUIDPipe()) requestId: string): Promise<void> {
        return this.friendshipsService.cancelRequest(userId, requestId);
    }

    @ApiNoContentResponse()
    @ApiNotFoundResponse({ description: 'Relation d’amitié introuvable' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':friendId')
    removeFriend(@UserId() userId: string, @Param('friendId', new ParseUUIDPipe()) friendId: string): Promise<void> {
        return this.friendshipsService.removeFriend(userId, friendId);
    }
}
