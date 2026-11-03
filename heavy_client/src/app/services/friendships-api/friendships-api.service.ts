import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { FriendProfileSummary, FriendRequestSummary, FriendSearchResult, FriendsSnapshot } from '@common/interfaces/friends/friends.interface';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({ providedIn: 'root' })
export class FriendshipsApiService {
    private readonly apiUrl = `${environment.serverUrl}/api/friends`;

    constructor(private readonly http: HttpClient) {}

    getSnapshot(): Observable<FriendsSnapshot> {
        return this.http.get<FriendsSnapshot>(this.apiUrl);
    }

    search(term: string): Observable<FriendSearchResult[]> {
        return this.http.get<FriendSearchResult[]>(`${this.apiUrl}/search`, { params: new HttpParams().set('q', term) });
    }

    sendRequest(targetUserId: string): Observable<FriendRequestSummary> {
        return this.http.post<FriendRequestSummary>(`${this.apiUrl}/requests`, { targetUserId });
    }

    acceptRequest(requestId: string): Observable<FriendProfileSummary> {
        return this.http.patch<FriendProfileSummary>(`${this.apiUrl}/requests/${requestId}/accept`, {});
    }

    rejectRequest(requestId: string): Observable<void> {
        return this.http.patch<void>(`${this.apiUrl}/requests/${requestId}/reject`, {});
    }

    cancelRequest(requestId: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/requests/${requestId}`);
    }

    getBlockedUsers(): Observable<FriendProfileSummary[]> {
        return this.http.get<FriendProfileSummary[]>(`${this.apiUrl}/blocks`);
    }

    blockUser(userId: string): Observable<void> {
        return this.http.put<void>(`${this.apiUrl}/blocks/${userId}`, {});
    }

    unblockUser(userId: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/blocks/${userId}`);
    }

    removeFriend(friendId: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${friendId}`);
    }
}
