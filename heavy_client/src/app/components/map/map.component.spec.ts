import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { mockMaps } from '@common/mocks/map-mocks';
import { of, Subject, throwError } from 'rxjs';
import { MapComponent } from './map.component';
import { provideTranslateService } from '@ngx-translate/core';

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
        expect(mode.textContent).toContain('gameMode.classic');

        expect(date.textContent.trim()).toBe('creation.lastModified');
    });

    it('should emit toggle event when visibility button clicked', () => {
        spyOn(component.toggle, 'emit');
        const icon = fixture.debugElement.query(By.css('.visibility-button'));
        icon.triggerEventHandler('click', null);

        expect(component.toggle.emit).toHaveBeenCalledWith(component.map._id);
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
