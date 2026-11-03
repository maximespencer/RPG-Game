import { NgTemplateOutlet } from '@angular/common';
import { MatMenuModule } from '@angular/material/menu';
import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { Component, OnDestroy, inject } from '@angular/core';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { FriendProfileSummary } from '@common/interfaces/friends/friends.interface';
import { TranslatePipe } from '@ngx-translate/core';

type FriendsSection = 'friends' | 'requests' | 'search' | 'blocked';

@Component({
    selector: 'app-friends-page',
    imports: [NgTemplateOutlet, MatMenuModule, DestructiveDialogComponent, PageHeaderComponent, TranslatePipe, NameColorPipe],
    templateUrl: './friends-page.component.html',
    styleUrl: './friends-page.component.scss',
})
export class FriendsPageComponent implements OnDestroy {
    readonly store = inject(FriendshipStoreService);
    private readonly supabase = inject(SupabaseService);

    activeSection: FriendsSection = 'friends';
    userToBlock: FriendProfileSummary | null = null;
    friendToRemove: FriendProfileSummary | null = null;

    ngOnDestroy(): void {
        this.store.deactivateSearch();
    }

    selectSection(section: FriendsSection): void {
        if (this.activeSection === section) {
            if (section === 'search') this.store.activateSearch();
            return;
        }
        if (this.activeSection === 'search') this.store.deactivateSearch();
        this.activeSection = section;
        this.store.clearMessages();
        if (section === 'search') this.store.activateSearch();
        if (section === 'blocked') void this.store.loadBlockedUsers();
    }

    onSearchInput(event: Event): void {
        this.store.setSearchTerm((event.target as HTMLInputElement).value);
    }

    avatarUrl(profile: FriendProfileSummary): string {
        return profile.customAvatarPath ? this.supabase.getAvatarPublicUrl(profile.customAvatarPath) : profile.avatar;
    }

    async confirmBlock(): Promise<void> {
        const user = this.userToBlock;
        this.userToBlock = null;
        if (user) await this.store.blockUser(user.id);
    }

    requestRemoval(friend: FriendProfileSummary): void {
        this.friendToRemove = friend;
    }

    cancelRemoval(): void {
        this.friendToRemove = null;
    }

    async confirmRemoval(): Promise<void> {
        const friend = this.friendToRemove;
        this.friendToRemove = null;
        if (friend) await this.store.removeFriend(friend.id);
    }
}
