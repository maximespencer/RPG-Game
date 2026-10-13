import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subscription } from 'rxjs';
import { ObjectPaletteComponent } from './object-palette.component';
import SpyObj = jasmine.SpyObj;

describe('ObjectPaletteComponent', () => {
    let component: ObjectPaletteComponent;
    let fixture: ComponentFixture<ObjectPaletteComponent>;
    let httpMock: HttpTestingController;
    let advancedEditorService: SpyObj<AdvancedEditorService>;
    let objectItemServiceSpy: SpyObj<ObjectItemService>;

    beforeEach(async () => {
        advancedEditorService = jasmine.createSpyObj('AdvancedEditorService', [
            'removeTileItem',
            'isSanctuary',
            'emitSanctuaryRemove',
            'handleDropBackInToolbox',
        ]);
        objectItemServiceSpy = jasmine.createSpyObj('ObjectItemService', ['objectCounter$', 'getObjectDescription', 'getObjectImage']);
        objectItemServiceSpy.objectCounter$ = of(new Map());

        await TestBed.configureTestingModule({
            imports: [ObjectPaletteComponent],
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: AdvancedEditorService, useValue: advancedEditorService },
                { provide: ObjectItemService, useValue: objectItemServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        httpMock = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(ObjectPaletteComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should subscribe on init and unsubscribe on destroy', () => {
        const unsubscribeSpy = spyOn(Subscription.prototype, 'unsubscribe').and.callThrough();

        component.ngOnInit();
        component.ngOnDestroy();

        expect(unsubscribeSpy).toHaveBeenCalled();
    });

    it('should return description from objectItemService', () => {
        objectItemServiceSpy.getObjectDescription.and.returnValue('A test object');
        const result = component.getObjectDescription(ObjectType.Flag);
        expect(result).toBe('A test object');
    });

    it('should call intern method of tileApplication that handles the drop', () => {
        const mockEvent: CdkDragDrop<ObjectItem[]> = {
            previousContainer: { id: 'toolbox' },
            item: { data: {} },
        } as unknown as CdkDragDrop<ObjectItem[]>;

        component['onDrop'](mockEvent);

        expect(advancedEditorService.handleDropBackInToolbox).toHaveBeenCalled();
    });
});
