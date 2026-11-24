import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Routes } from '@angular/router';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { AdminService } from '@app/services/admin/admin.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { EditorPopupService } from '@app/services/editor-popup/editor-popup.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { MapState } from '@common/enums/map-state.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { mockMaps } from '@common/mocks/map-mocks';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { AdminPageComponent } from './admin-page.component';
import SpyObj = jasmine.SpyObj;
const routes: Routes = [];

describe('AdminPageComponent', () => {
    let component: AdminPageComponent;
    let fixture: ComponentFixture<AdminPageComponent>;
    let mockAdminServiceSpy: SpyObj<AdminService>;
    let mockEditorPopupSpy: SpyObj<EditorPopupService>;
    let mockSocketService: jasmine.SpyObj<MapSocketService>;
    let mapsChanged$: Subject<void>;

    beforeEach(async () => {
        mockAdminServiceSpy = jasmine.createSpyObj('AdminService', ['fetchManageableMaps', 'deleteMap', 'setMapState', 'duplicateMap']);

        mockEditorPopupSpy = jasmine.createSpyObj('EditorPopupService', ['openDialog']);
        mockAdminServiceSpy.fetchManageableMaps.and.returnValue(of([]));
        mapsChanged$ = new Subject<void>();
        mockSocketService = jasmine.createSpyObj('MapSocketService', ['onMapsChanged']);
        mockSocketService.onMapsChanged.and.returnValue(mapsChanged$.asObservable());

        await TestBed.configureTestingModule({
            imports: [AdminPageComponent],
            providers: [
                provideTranslateService(),
                provideRouter(routes),
                provideNoopAnimations(),
                provideHttpClient(),
                { provide: AdminService, useValue: mockAdminServiceSpy },
                { provide: EditorPopupService, useValue: mockEditorPopupSpy },
                { provide: MapSocketService, useValue: mockSocketService },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject({ id: 'owner-1' } as UserProfile) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AdminPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('onFetchMaps', () => {
        it('should fetch maps successfully', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.and.returnValue(of(mockMaps));

            component.onFetchMaps();

            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalled();
            expect(component.maps).toEqual(mockMaps);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set info alert if no maps available', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.and.returnValue(of([]));

            component.onFetchMaps();

            expect(component.maps).toEqual([]);
            expect(component['alertMessage']).toBe(AlertMessage.NoMapsAvailable);
            expect(component['alertType']).toBe(AlertType.Info);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set error alert on fetch error', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onFetchMaps();

            expect(component['alertMessage']).toBe(AlertMessage.MapFetchError);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));
    });

    describe('live updates (3.6.2.23–25)', () => {
        it('should refetch the manageable list on maps.changed', () => {
            mockAdminServiceSpy.fetchManageableMaps.calls.reset();
            mockAdminServiceSpy.fetchManageableMaps.and.returnValue(of(mockMaps));

            mapsChanged$.next();

            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalledTimes(1);
            expect(component.maps).toEqual(mockMaps);
        });

        it('should keep the newest list when an older refetch answers last', () => {
            const older$ = new Subject<typeof mockMaps>();
            const newer$ = new Subject<typeof mockMaps>();
            mockAdminServiceSpy.fetchManageableMaps.and.returnValues(older$, newer$);

            mapsChanged$.next();
            mapsChanged$.next();
            newer$.next([mockMaps[0]]);
            older$.next(mockMaps);

            expect(component.maps).toEqual([mockMaps[0]]);
        });

        it('does not let the initial placeholder response overwrite a completed preview', () => {
            const initial = new Subject<typeof mockMaps>();
            const refreshed = new Subject<typeof mockMaps>();
            mockAdminServiceSpy.fetchManageableMaps.and.returnValues(initial, refreshed);

            component.onFetchMaps();
            mapsChanged$.next();
            const completed = [{ ...mockMaps[0], image: 'data:image/jpeg;base64,finished' }];
            refreshed.next(completed);
            initial.next([{ ...mockMaps[0], image: 'placeholder' }]);

            expect(component.maps).toEqual(completed);
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('app-map img.image').getAttribute('src')).toBe(completed[0].image);
        });

        it('should keep the current list when a live refresh fails', () => {
            component.maps = [...mockMaps];
            mockAdminServiceSpy.fetchManageableMaps.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            mapsChanged$.next();

            expect(component.maps).toEqual(mockMaps);
        });
    });

    describe('isOwner', () => {
        it("should only mark the current user's maps as owned", () => {
            expect(component.isOwner(mockMaps[1])).toBeTrue(); // owner-1
            expect(component.isOwner(mockMaps[3])).toBeFalse(); // owner-2
            expect(component.isOwner(mockMaps[0])).toBeFalse(); // ownerless
        });
    });

    describe('onStateChange', () => {
        beforeEach(() => {
            component.maps = mockMaps.map((map) => ({ ...map }));
        });

        it('should send the state change and confirm it', fakeAsync(() => {
            mockAdminServiceSpy.setMapState.and.returnValue(of({ ...mockMaps[1], state: MapState.Public }));

            component.onStateChange({ id: '2', state: MapState.Public });

            expect(mockAdminServiceSpy.setMapState).toHaveBeenCalledWith('2', MapState.Public);
            expect(component.maps.find((map) => map._id === '2')?.state).toBe(MapState.Public);
            expect(component['alertMessage']).toBe(AlertMessage.MapStateUpdated);
            expect(component['alertType']).toBe(AlertType.Success);
            tick(TIMEOUT_DURATION);
        }));

        it('should alert and refetch when the server forbids the change', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.calls.reset();
            mockAdminServiceSpy.setMapState.and.returnValue(throwError(() => new Error(MapErrorResponses.Forbidden)));

            component.onStateChange({ id: '4', state: MapState.Private });

            expect(component['alertMessage']).toBe(AlertMessage.MapForbidden);
            expect(component['alertType']).toBe(AlertType.Error);
            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalled();
            tick(TIMEOUT_DURATION);
        }));

        it('should report a map that is gone', fakeAsync(() => {
            mockAdminServiceSpy.setMapState.and.returnValue(throwError(() => new Error(MapErrorResponses.MapNotFound)));

            component.onStateChange({ id: '2', state: MapState.Shared });

            expect(component['alertMessage']).toBe(AlertMessage.MapNotFound);
            tick(TIMEOUT_DURATION);
        }));

        it('should report any other failure as a state error', fakeAsync(() => {
            mockAdminServiceSpy.setMapState.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onStateChange({ id: '2', state: MapState.Shared });

            expect(component['alertMessage']).toBe(AlertMessage.MapStateError);
            tick(TIMEOUT_DURATION);
        }));
    });

    describe('onDuplicateMap', () => {
        it('should duplicate, confirm and refetch the list so the copy appears', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.calls.reset();
            mockAdminServiceSpy.duplicateMap.and.returnValue(of({ ...mockMaps[0], _id: 'copy', name: `${mockMaps[0].name}_copie` }));

            component.onDuplicateMap('1');

            expect(mockAdminServiceSpy.duplicateMap).toHaveBeenCalledWith('1');
            expect(component['alertMessage']).toBe(AlertMessage.MapDuplicated);
            expect(component['alertType']).toBe(AlertType.Success);
            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalled();
            tick(TIMEOUT_DURATION);
        }));

        it('should alert and refetch when the map is no longer public', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.calls.reset();
            mockAdminServiceSpy.duplicateMap.and.returnValue(throwError(() => new Error(MapErrorResponses.Forbidden)));

            component.onDuplicateMap('4');

            expect(component['alertMessage']).toBe(AlertMessage.MapForbidden);
            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalled();
            tick(TIMEOUT_DURATION);
        }));

        it('should report any other failure as a duplication error', fakeAsync(() => {
            mockAdminServiceSpy.duplicateMap.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onDuplicateMap('1');

            expect(component['alertMessage']).toBe(AlertMessage.MapDuplicateError);
            tick(TIMEOUT_DURATION);
        }));
    });

    describe('onDeleteMap', () => {
        beforeEach(() => {
            component.maps = [...mockMaps];
        });

        it('should delete map successfully and show success alert', fakeAsync(() => {
            const id = mockMaps[0]._id;
            mockAdminServiceSpy.deleteMap.and.returnValue(of({}));

            component.onDeleteMap(id);

            expect(mockAdminServiceSpy.deleteMap).toHaveBeenCalledWith(id);
            expect(component.maps.find((m) => m._id === id)).toBeUndefined();
            expect(component['alertMessage']).toBe(AlertMessage.MapDeletedSuccess);
            expect(component['alertType']).toBe(AlertType.Success);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set error alert if map not found', () => {
            component.onDeleteMap('unknown');

            expect(component['alertMessage']).toBe(AlertMessage.MapDeleteError);
            expect(component['alertType']).toBe(AlertType.Error);
            expect(mockAdminServiceSpy.deleteMap).not.toHaveBeenCalled();
        });

        it('should handle delete error (generic)', fakeAsync(() => {
            const id = mockMaps[0]._id;
            mockAdminServiceSpy.deleteMap.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onDeleteMap(id);

            expect(component['alertMessage']).toBe(AlertMessage.MapDeleteError);
            expect(component['alertType']).toBe(AlertType.Error);
            expect(mockAdminServiceSpy.deleteMap).toHaveBeenCalledWith(id);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should handle MapAlreadyDeleted error', fakeAsync(() => {
            const id = mockMaps[0]._id;
            mockAdminServiceSpy.deleteMap.and.returnValue(throwError(() => new Error(MapErrorResponses.MapAlreadyDeleted)));

            component.onDeleteMap(id);

            expect(component['alertMessage']).toBe(AlertMessage.MapAlreadyDeleted);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should alert and refetch when the server forbids the delete', fakeAsync(() => {
            mockAdminServiceSpy.fetchManageableMaps.calls.reset();
            mockAdminServiceSpy.deleteMap.and.returnValue(throwError(() => new Error(MapErrorResponses.Forbidden)));

            component.onDeleteMap(mockMaps[2]._id);

            expect(component['alertMessage']).toBe(AlertMessage.MapForbidden);
            expect(mockAdminServiceSpy.fetchManageableMaps).toHaveBeenCalled();
            tick(TIMEOUT_DURATION);
        }));
    });

    describe('deleteMapById', () => {
        it('should remove map from list', () => {
            component.maps = [...mockMaps];
            const id = mockMaps[0]._id;

            component.deleteMapById(id);

            expect(component.maps.some((m) => m._id === id)).toBeFalse();
        });
    });

    it('should call openDialog when onCreateNew is called', () => {
        component.onCreateNew();
        expect(mockEditorPopupSpy.openDialog).toHaveBeenCalled();
    });
});
