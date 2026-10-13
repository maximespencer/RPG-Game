import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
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
import { Map } from '@common/interfaces/map.interface';
import { mockMaps } from '@common/mocks/map-mocks';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { AdminPageComponent } from './admin-page.component';
import SpyObj = jasmine.SpyObj;
import { provideTranslateService } from '@ngx-translate/core';
const routes: Routes = [];

describe('AdminPageComponent', () => {
    let component: AdminPageComponent;
    let fixture: ComponentFixture<AdminPageComponent>;
    let mockAdminServiceSpy: SpyObj<AdminService>;
    let mockEditorPopupSpy: SpyObj<EditorPopupService>;
    let mockSocketService: jasmine.SpyObj<MapSocketService>;
    let mapsUpdated$: Subject<Map[]>;

    beforeEach(async () => {
        mockAdminServiceSpy = jasmine.createSpyObj('AdminService', ['fetchMaps', 'deleteMap', 'toggleMapVisibility']);

        mockEditorPopupSpy = jasmine.createSpyObj('EditorPopupService', ['openDialog']);
        mockAdminServiceSpy.fetchMaps.and.returnValue(of([]));
        mapsUpdated$ = new Subject<Map[]>();
        mockSocketService = jasmine.createSpyObj('MapSocketService', ['listenMapsUpdated', 'disconnect']);
        mockSocketService.listenMapsUpdated.and.returnValue(mapsUpdated$.asObservable());

        await TestBed.configureTestingModule({
            imports: [AdminPageComponent],
            providers: [
                provideTranslateService(),
                provideRouter(routes),
                { provide: AdminService, useValue: mockAdminServiceSpy },
                { provide: EditorPopupService, useValue: mockEditorPopupSpy },
                { provide: MapSocketService, useValue: mockSocketService },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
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
            mockAdminServiceSpy.fetchMaps.and.returnValue(of(mockMaps));

            component.onFetchMaps();

            expect(mockAdminServiceSpy.fetchMaps).toHaveBeenCalled();
            expect(component.maps).toEqual(mockMaps);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set info alert if no maps available', fakeAsync(() => {
            mockAdminServiceSpy.fetchMaps.and.returnValue(of([]));

            component.onFetchMaps();

            expect(mockAdminServiceSpy.fetchMaps).toHaveBeenCalled();
            expect(component.maps).toEqual([]);
            expect(component['alertMessage']).toBe(AlertMessage.NoMapsAvailable);
            expect(component['alertType']).toBe(AlertType.Info);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set error alert on fetch error', fakeAsync(() => {
            mockAdminServiceSpy.fetchMaps.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onFetchMaps();

            expect(mockAdminServiceSpy.fetchMaps).toHaveBeenCalled();
            expect(component['alertMessage']).toBe(AlertMessage.MapFetchError);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should update maps when socket emits new maps', () => {
            mockAdminServiceSpy.fetchMaps.and.returnValue(of([]));

            component.ngOnInit();
            mapsUpdated$.next(mockMaps);

            const expected = mockMaps;
            expect(component.maps).toEqual(expected);
        });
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
            spyOn(component, 'onFetchMaps').and.stub();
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
            spyOn(component, 'onFetchMaps').and.stub();
            mockAdminServiceSpy.deleteMap.and.returnValue(throwError(() => ({ message: MapErrorResponses.MapAlreadyDeleted })));

            component.onDeleteMap(id);

            expect(component['alertMessage']).toBe(AlertMessage.MapAlreadyDeleted);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));
    });

    describe('onToggleVisibility', () => {
        beforeEach(() => {
            component.maps = mockMaps.map((m) => ({ ...m }));
        });

        it('should toggle visibility successfully and show success alert', fakeAsync(() => {
            const id = component.maps[0]._id;
            const initial = component.maps[0].isVisible;

            mockAdminServiceSpy.toggleMapVisibility.and.returnValue(of({ ...component.maps[0], isVisible: !initial }));

            component.onToggleVisibility(id);

            expect(mockAdminServiceSpy.toggleMapVisibility).toHaveBeenCalled();
            const toggled = component.maps.find((m) => m._id === id);
            expect(toggled?.isVisible).toBe(!initial);
            expect(component['alertMessage']).toBe(AlertMessage.MapVisibilityUpdated);
            expect(component['alertType']).toBe(AlertType.Success);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should set error alert if map not found', () => {
            component.onToggleVisibility('unknown');

            expect(component['alertMessage']).toBe(AlertMessage.MapVisibilityError);
            expect(component['alertType']).toBe(AlertType.Error);
            expect(mockAdminServiceSpy.toggleMapVisibility).not.toHaveBeenCalled();
        });

        it('should handle toggle error (generic)', fakeAsync(() => {
            const id = component.maps[0]._id;
            spyOn(component, 'onFetchMaps').and.stub();
            mockAdminServiceSpy.toggleMapVisibility.and.returnValue(throwError(() => new Error(MapErrorResponses.ServerProblem)));

            component.onToggleVisibility(id);

            expect(component['alertMessage']).toBe(AlertMessage.MapVisibilityError);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
        }));

        it('should handle MapNotFound error', fakeAsync(() => {
            const id = component.maps[0]._id;
            spyOn(component, 'onFetchMaps').and.stub();
            mockAdminServiceSpy.toggleMapVisibility.and.returnValue(throwError(() => ({ message: MapErrorResponses.MapNotFound })));

            component.onToggleVisibility(id);

            expect(component['alertMessage']).toBe(AlertMessage.MapNotFound);
            expect(component['alertType']).toBe(AlertType.Error);

            tick(TIMEOUT_DURATION);
            expect(component['alertMessage']).toBeNull();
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

    describe('toggleById', () => {
        it('should toggle visibility of a map', () => {
            component.maps = [...mockMaps];
            const id = mockMaps[0]._id;
            const initial = mockMaps[0].isVisible;

            component.toggleById(id);

            const updated = component.maps.find((m) => m._id === id);
            expect(updated?.isVisible).toBe(!initial);
        });
    });

    it('should call openDialog when onCreateNew is called', () => {
        component.onCreateNew();
        expect(mockEditorPopupSpy.openDialog).toHaveBeenCalled();
    });
});
