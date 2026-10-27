import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { FriendshipsApiService } from './friendships-api.service';

describe('FriendshipsApiService', () => {
    let service: FriendshipsApiService;
    let http: HttpTestingController;
    const apiUrl = `${environment.serverUrl}/api/friends`;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [FriendshipsApiService, provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(FriendshipsApiService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('loads the caller snapshot', () => {
        service.getSnapshot().subscribe();
        const request = http.expectOne(apiUrl);
        expect(request.request.method).toBe('GET');
        request.flush({ friends: [], incomingRequests: [], outgoingRequests: [] });
    });

    it('searches with an encoded query parameter', () => {
        service.search('alice & bob').subscribe();
        const request = http.expectOne((candidate) => candidate.url === `${apiUrl}/search`);
        expect(request.request.params.get('q')).toBe('alice & bob');
        request.flush([]);
    });

    it('sends a request using only the target profile UUID', () => {
        service.sendRequest('target-id').subscribe();
        const request = http.expectOne(`${apiUrl}/requests`);
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({ targetUserId: 'target-id' });
        request.flush({});
    });

    it('accepts and rejects by relationship id', () => {
        service.acceptRequest('request-id').subscribe();
        service.rejectRequest('request-id').subscribe();

        const accept = http.expectOne(`${apiUrl}/requests/request-id/accept`);
        const reject = http.expectOne(`${apiUrl}/requests/request-id/reject`);
        expect(accept.request.method).toBe('PATCH');
        expect(reject.request.method).toBe('PATCH');
        accept.flush({});
        reject.flush(null);
    });

    it('cancels an outgoing request by relationship id', () => {
        service.cancelRequest('request-id').subscribe();
        const request = http.expectOne(`${apiUrl}/requests/request-id`);
        expect(request.request.method).toBe('DELETE');
        request.flush(null);
    });

    it('removes a friendship by the other account UUID', () => {
        service.removeFriend('friend-id').subscribe();
        const request = http.expectOne(`${apiUrl}/friend-id`);
        expect(request.request.method).toBe('DELETE');
        request.flush(null);
    });
});
