import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { Map } from '@common/interfaces/map.interface';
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
    let mapsUpdated$: Subject<Map[]>;

    beforeEach(async () => {
        mockGameListService = jasmine.createSpyObj('GameListService', ['fetchVisibleMaps']);
        mapsUpdated$ = new Subject<Map[]>();
        mockSocketService = jasmine.createSpyObj('MapSocketService', ['listenMapsUpdated', 'disconnect']);
        mockSocketService.listenMapsUpdated.and.returnValue(mapsUpdated$.asObservable());
        mockAlertService = jasmine.createSpyObj('AlertService', ['showAlert'], {
            alertMessage$: of(null),
            alertType$: of(AlertType.Info),
        });

        await TestBed.configureTestingModule({
            imports: [VisibleMapsComponent, CommonModule],
            providers: [
                { provide: VisibleMapsService, useValue: mockGameListService },
                { provide: MapSocketService, useValue: mockSocketService },
                { provide: AlertService, useValue: mockAlertService },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(VisibleMapsComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should fetch maps on init', () => {
        mockGameListService.fetchVisibleMaps.and.returnValue(of(mockMaps));

        component.ngOnInit();

        expect(mockGameListService.fetchVisibleMaps).toHaveBeenCalled();
        expect(component.gameList).toEqual(mockMaps);
    });

    it('should show alert when no maps available', () => {
        mockGameListService.fetchVisibleMaps.and.returnValue(of([]));

        component.ngOnInit();

        expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.NoMapsAvailable, AlertType.Info);
    });

    it('should handle error when fetching maps', () => {
        mockGameListService.fetchVisibleMaps.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

        component.ngOnInit();

        expect(mockGameListService.fetchVisibleMaps).toHaveBeenCalled();
        expect(mockAlertService.showAlert).toHaveBeenCalledWith(AlertMessage.MapFetchError, AlertType.Error);
    });

    it('should update gameList when socket emits new maps', () => {
        mockGameListService.fetchVisibleMaps.and.returnValue(of([]));

        component.ngOnInit();
        mapsUpdated$.next(mockMaps);

        const expected = mockMaps.filter((map) => map.isVisible);
        expect(component.gameList).toEqual(expected);
    });

    it('should call disconnect on ngOnDestroy', () => {
        component.ngOnDestroy();
        expect(mockSocketService.disconnect).toHaveBeenCalled();
    });

    it('should set sessionStorage and navigate to form when goToForm is called', () => {
        const setItemSpy = spyOn(sessionStorage, 'setItem');

        // Accessing a private Router instance for testing purposes.
        // Type `any` is used intentionally here to bypass TypeScript’s visibility restrictions
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const navigateSpy = spyOn((component as any).router, 'navigate');

        const gameId = '1';
        const size = BoardSize.Small;
        const maxPlayers = 2;
        component.goToForm(gameId, size);

        expect(setItemSpy).toHaveBeenCalledWith(SessionStorageKeys.FromInitialPage, 'true');
        expect(navigateSpy).toHaveBeenCalledWith(['/creation/form', gameId, maxPlayers]);
    });
});
