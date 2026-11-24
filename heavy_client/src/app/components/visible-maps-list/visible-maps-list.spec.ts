import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { VisibleMapsComponent } from './visible-maps-list';

describe('VisibleMapsComponent', () => {
    let component: VisibleMapsComponent;
    let fixture: ComponentFixture<VisibleMapsComponent>;
    let mockGameListService: jasmine.SpyObj<VisibleMapsService>;
    let mockSocketService: jasmine.SpyObj<MapSocketService>;
    let mockAlertService: jasmine.SpyObj<AlertService>;
    let mapsChanged$: Subject<void>;
    let mockSocketClient: jasmine.SpyObj<SocketClientService>;

    beforeEach(async () => {
        mockGameListService = jasmine.createSpyObj('GameListService', ['fetchPlayableMaps']);
        mapsChanged$ = new Subject<void>();
        mockSocketService = jasmine.createSpyObj('MapSocketService', ['onMapsChanged']);
        mockSocketService.onMapsChanged.and.returnValue(mapsChanged$.asObservable());
        mockSocketClient = jasmine.createSpyObj('SocketClientService', ['disconnect']);
        mockAlertService = jasmine.createSpyObj('AlertService', ['showAlert'], {
            alertMessage$: of(null),
            alertType$: of(AlertType.Info),
        });

        await TestBed.configureTestingModule({
            imports: [VisibleMapsComponent, CommonModule],
            providers: [
                provideTranslateService(),
                { provide: VisibleMapsService, useValue: mockGameListService },
                { provide: MapSocketService, useValue: mockSocketService },
                { provide: SocketClientService, useValue: mockSocketClient },
                { provide: AlertService, useValue: mockAlertService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(VisibleMapsComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should fetch maps on init', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of(mockMaps));

        component.ngOnInit();

        expect(mockGameListService.fetchPlayableMaps).toHaveBeenCalled();
        expect(component.gameList).toEqual(mockMaps);
    });

    it('should show alert when no maps available', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([]));

        component.ngOnInit();

        expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.NoMapsAvailable, AlertType.Info);
    });

    it('should handle error when fetching maps', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

        component.ngOnInit();

        expect(mockGameListService.fetchPlayableMaps).toHaveBeenCalled();
        expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapFetchError, AlertType.Error);
    });

    it('should refetch the playable list on maps.changed (3.6.2.26)', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([]));
        component.ngOnInit();
        mockGameListService.fetchPlayableMaps.and.returnValue(of(mockMaps));

        mapsChanged$.next();

        expect(mockGameListService.fetchPlayableMaps).toHaveBeenCalledTimes(2);
        expect(component.gameList).toEqual(mockMaps);
    });

    it('should keep the newest list when an older refetch answers last', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([]));
        component.ngOnInit();
        const older$ = new Subject<typeof mockMaps>();
        const newer$ = new Subject<typeof mockMaps>();
        mockGameListService.fetchPlayableMaps.and.returnValues(older$, newer$);

        mapsChanged$.next();
        mapsChanged$.next();
        newer$.next([mockMaps[0]]);
        older$.next(mockMaps);

        expect(component.gameList).toEqual([mockMaps[0]]);
    });

    it('does not let the initial placeholder response overwrite a completed preview', () => {
        const initial = new Subject<typeof mockMaps>();
        const refreshed = new Subject<typeof mockMaps>();
        mockGameListService.fetchPlayableMaps.and.returnValues(initial, refreshed);

        component.ngOnInit();
        mapsChanged$.next();
        const completed = [{ ...mockMaps[0], image: 'data:image/jpeg;base64,finished' }];
        refreshed.next(completed);
        initial.next([{ ...mockMaps[0], image: 'placeholder' }]);

        expect(component.gameList).toEqual(completed);
    });

    it('should show every playable map with its state badge, private ones included', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([mockMaps[1]])); // private, owned by the viewer

        fixture.detectChanges();

        expect(fixture.nativeElement.querySelectorAll('.map').length).toBe(1);
        expect(fixture.nativeElement.querySelector('app-map-state-badge').textContent).toContain('mapState.private');
    });

    it('should show who created each map, or « — » when unknown', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(
            of([
                { ...mockMaps[0], _id: 'a', ownerUsername: 'Elias' },
                { ...mockMaps[0], _id: 'b', ownerUsername: null },
            ]),
        );

        fixture.detectChanges();

        const owners = [...fixture.nativeElement.querySelectorAll('.owner')].map((el: HTMLElement) => el.textContent?.trim());
        expect(owners).toEqual(['map.ownedBy Elias', 'map.ownedBy —']);
    });

    it('should open the access dialog when a map is clicked', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([mockMaps[0]]));
        fixture.detectChanges();

        fixture.nativeElement.querySelector('.map').click();
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('app-destructive-dialog')).not.toBeNull();
        expect(component['pendingMap']).toEqual({ gameId: mockMaps[0]._id, size: mockMaps[0].size });
    });

    it('should not disconnect the shared socket when leaving the view', () => {
        mockGameListService.fetchPlayableMaps.and.returnValue(of([]));
        fixture.detectChanges();

        fixture.destroy();

        expect(mockSocketClient.disconnect).not.toHaveBeenCalled();
    });

    it('should ask for access after selecting a map, then navigate with the chosen access', () => {
        const setItemSpy = spyOn(sessionStorage, 'setItem');

        // Accessing a private Router instance for testing purposes.
        // Type `any` is used intentionally here to bypass TypeScript’s visibility restrictions
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const navigateSpy = spyOn((component as any).router, 'navigate');

        const gameId = '1';
        const size = BoardSize.Small;
        const maxPlayers = 2;
        component['askForAccess'](gameId, size);

        expect(component['pendingMap']).toEqual({ gameId, size });
        expect(navigateSpy).not.toHaveBeenCalled();

        component['goToForm'](GameAccess.FriendsOnly);

        expect(setItemSpy).toHaveBeenCalledWith(SessionStorageKeys.FromInitialPage, 'true');
        expect(navigateSpy).toHaveBeenCalledWith(['/creation/form', gameId, maxPlayers], { queryParams: { access: GameAccess.FriendsOnly } });
        expect(component['pendingMap']).toBeNull();
    });
});
