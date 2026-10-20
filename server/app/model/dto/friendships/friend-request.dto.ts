import { FriendRequestSummary, FriendsSnapshot } from '@common/interfaces/friends/friends.interface';
import { ApiProperty } from '@nestjs/swagger';
import { FriendProfileSummaryDto } from './friend-profile.dto';

export class FriendRequestSummaryDto implements FriendRequestSummary {
    @ApiProperty({ format: 'uuid' })
    id: string;

    @ApiProperty({ type: FriendProfileSummaryDto })
    profile: FriendProfileSummaryDto;

    @ApiProperty({ format: 'date-time' })
    createdAt: string;
}

export class FriendsSnapshotDto implements FriendsSnapshot {
    @ApiProperty({ type: FriendProfileSummaryDto, isArray: true })
    friends: FriendProfileSummaryDto[];

    @ApiProperty({ type: FriendRequestSummaryDto, isArray: true })
    incomingRequests: FriendRequestSummaryDto[];

    @ApiProperty({ type: FriendRequestSummaryDto, isArray: true })
    outgoingRequests: FriendRequestSummaryDto[];
}
