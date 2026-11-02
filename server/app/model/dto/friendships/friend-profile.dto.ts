import { AvatarEnum } from '@common/enums/avatar.enum';
import { FriendProfileSummary, FriendSearchResult, PendingRelationship } from '@common/interfaces/friends/friends.interface';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FriendProfileSummaryDto implements FriendProfileSummary {
    @ApiProperty({ format: 'uuid' })
    id: string;

    @ApiProperty()
    username: string;

    @ApiProperty({ enum: AvatarEnum })
    avatar: AvatarEnum;

    @ApiPropertyOptional({ nullable: true })
    customAvatarPath?: string | null;

    @ApiProperty()
    isOnline: boolean;
}

export class FriendSearchResultDto extends FriendProfileSummaryDto implements FriendSearchResult {
    @ApiPropertyOptional()
    isFriend?: boolean;

    @ApiPropertyOptional()
    isBlocked?: boolean;

    @ApiProperty({ enum: ['none', 'incoming', 'outgoing'] })
    pendingRelationship: PendingRelationship;

    @ApiPropertyOptional({ format: 'uuid' })
    requestId?: string;
}
