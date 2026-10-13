import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { MapState } from '@common/enums/map-state.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { MapComponent } from './map.component';

describe('MapComponent', () => {
    let component: MapComponent;
    let fixture: ComponentFixture<MapComponent>;
    let mapStorageService: jasmine.SpyObj<MapStorageService>;
    let router: jasmine.SpyObj<Router>;
    let alertServiceSpy: jasmine.SpyObj<AlertService>;

    let mockAlertMessageSubject: Subject<AlertMessage | null>;
    let mockAlertTypeSubject: Subject<AlertType>;

    beforeEach(async () => {
        const mapStorageSpy = jasmine.createSpyObj('MapStorageService', ['fetchMap']);
        const routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        mockAlertMessageSubject = new Subject<AlertMessage | null>();
        mockAlertTypeSubject = new Subject<AlertType>();

        alertServiceSpy = jasmine.createSpyObj('AlertService', ['showAlert'], {
            alertMessage$: mockAlertMessageSubject.asObservable(),
            alertType$: mockAlertTypeSubject.asObservable(),
        });

        alertServiceSpy.showAlert.and.callFake((message: AlertMessage, type: AlertType) => {
            mockAlertMessageSubject.next(message);
            mockAlertTypeSubject.next(type);
        });

        await TestBed.configureTestingModule({
            imports: [MapComponent],
            providers: [
                provideTranslateService(),
                { provide: MapStorageService, useValue: mapStorageSpy },
                { provide: Router, useValue: routerSpy },
                { provide: AlertService, useValue: alertServiceSpy },
                provideNoopAnimations(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MapComponent);
        component = fixture.componentInstance;
        component.map = mockMaps[0];

        mapStorageService = TestBed.inject(MapStorageService) as jasmine.SpyObj<MapStorageService>;
        router = TestBed.inject(Router) as jasmine.SpyObj<Router>;

        fixture.detectChanges();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize showDialog to false', () => {
        expect(component.showDialog).toBeFalse();
    });

    it('should display map information correctly', () => {
        const name = fixture.debugElement.query(By.css('.name')).nativeElement;
        const size = fixture.debugElement.query(By.css('.size')).nativeElement;
        const mode = fixture.debugElement.query(By.css('.mode')).nativeElement;
        const date = fixture.debugElement.query(By.css('.modification-date')).nativeElement;

        expect(name.textContent).toContain(component.map.name);
        expect(size.textContent).toContain(component.map.size);
        expect(mode.textContent).toContain('editor.gameTypeClassic');

        expect(date.textContent.trim()).toBe('creation.lastModified');
    });

    it('should show a state selector to the owner', () => {
        component.map = { ...mockMaps[1], ownerUsername: 'alice' };
        component.isOwner = true;
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('mat-select.state-select')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('app-map-state-badge')).toBeNull();
    });

    it('should show a read-only state badge to anyone else', () => {
        component.map = { ...mockMaps[3], ownerUsername: 'bob' };
        component.isOwner = false;
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('mat-select.state-select')).toBeNull();
        expect(fixture.nativeElement.querySelector('app-map-state-badge').textContent).toContain('mapState.public');
    });

    it('should show the owner username (3.6.2.22)', () => {
        component.map = { ...mockMaps[1], ownerUsername: 'alice' };
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.owner').textContent).toContain('alice');
    });

    it('should show a dash for an ownerless map', () => {
        component.map = { ...mockMaps[0], ownerUsername: null };
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.owner').textContent).toContain('—');
    });

    it('should emit stateChange only when the state actually changes', () => {
        component.map = mockMaps[1]; // private
        const emitted: { id: string; state: MapState }[] = [];
        component.stateChange.subscribe((change) => emitted.push(change));

        component.onStateSelected(MapState.Private);
        component.onStateSelected(MapState.Shared);

        expect(emitted).toEqual([{ id: '2', state: MapState.Shared }]);
    });

    it('should offer duplication on a public map, owned or not (3.6.1.15)', () => {
        component.map = mockMaps[0]; // public, ownerless
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.duplicate-button')).not.toBeNull();

        component.map = mockMaps[3]; // public, someone else's
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.duplicate-button')).not.toBeNull();
    });

    it('should not offer duplication on a private or privé-partagé map', () => {
        component.isOwner = true;
        component.map = mockMaps[1]; // private
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.duplicate-button')).toBeNull();

        component.map = mockMaps[2]; // shared
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.duplicate-button')).toBeNull();
    });

    it('should emit duplicate with the map id when the button is clicked', () => {
        component.map = mockMaps[0];
        fixture.detectChanges();
        spyOn(component.duplicate, 'emit');

        fixture.nativeElement.querySelector('.duplicate-button').click();

        expect(component.duplicate.emit).toHaveBeenCalledWith(mockMaps[0]._id);
    });

    it('should open destructive dialog on delete', () => {
        const deleteButton = fixture.debugElement.query(By.css('.delete-button'));
        deleteButton.nativeElement.click();
        fixture.detectChanges();

        expect(component.showDialog).toBeTrue();
        const dialog = fixture.debugElement.query(By.css('app-destructive-dialog'));
        expect(dialog).toBeTruthy();
    });

    it('should emit delete and close dialog on confirm', () => {
        spyOn(component.delete, 'emit');
        component.showDialog = true;

        component.handleDialogOk();
        fixture.detectChanges();

        expect(component.showDialog).toBeFalse();
        expect(component.delete.emit).toHaveBeenCalledWith(component.map._id);
    });

    it('should close dialog without emitting delete on cancel', () => {
        spyOn(component.delete, 'emit');
        component.showDialog = true;

        component.handleDialogCancel();
        fixture.detectChanges();

        expect(component.showDialog).toBeFalse();
        expect(component.delete.emit).not.toHaveBeenCalled();
    });

    it('should display map description in tooltip', () => {
        const tooltip = fixture.debugElement.query(By.css('.tooltip')).nativeElement;
        expect(tooltip.textContent.trim()).toBe(component.map.description);
    });

    // --- Tests for onMapClick

    it('should navigate to edition page on successful map click', () => {
        mapStorageService.fetchMap.and.returnValue(of(component.map));
        component.onMapClick();

        expect(mapStorageService.fetchMap).toHaveBeenCalledWith(component.map._id);
        expect(router.navigate).toHaveBeenCalledWith([`/edition/${component.map._id}`]);
    });

    it('should show alert when map click fails', fakeAsync(() => {
        mapStorageService.fetchMap.and.returnValue(throwError(() => new Error('Not found')));

        component.onMapClick();
        tick();

        expect(component.alertMessage).toBe(AlertMessage.MapNotFound);
        expect(component.alertType).toBe(AlertType.Error);
        expect(alertServiceSpy.showAlert).toHaveBeenCalledWith(AlertMessage.MapNotFound, AlertType.Error);
    }));
});
