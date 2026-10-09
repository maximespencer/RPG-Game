import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditorService } from '@app/services/editor-service/editor.service';
import { provideTranslateService } from '@ngx-translate/core';
import { GameSettingsComponent } from './game-settings.component';
import SpyObj = jasmine.SpyObj;

describe('GameSettingsComponent', () => {
    let component: GameSettingsComponent;
    let fixture: ComponentFixture<GameSettingsComponent>;
    let httpMock: HttpTestingController;
    let editorServiceSpy: SpyObj<EditorService>;

    beforeEach(async () => {
        editorServiceSpy = jasmine.createSpyObj('EditorService', ['initializeMap']);
        editorServiceSpy.updatedName = 'a name';
        editorServiceSpy.updatedDescription = 'a description';

        await TestBed.configureTestingModule({
            imports: [GameSettingsComponent],
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: EditorService, useValue: editorServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        httpMock = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(GameSettingsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize name and description from editorService', () => {
        expect(component['name']).toBe('a name');
        expect(component['description']).toBe('a description');
    });

    it('should update name and editorService when onNameInput is called', () => {
        component['onNameInput']('new name');

        expect(component['name']).toBe('new name');
        expect(editorServiceSpy.updatedName).toBe('new name');
    });

    it('should update description and editorService when onDescriptionInput is called', () => {
        component['onDescriptionInput']('new description');

        expect(component['description']).toBe('new description');
        expect(editorServiceSpy.updatedDescription).toBe('new description');
    });

    it('should emit saveClicked and update editorService when onSave is called', () => {
        spyOn(component.saveClicked, 'emit');

        component['name'] = 'name';
        component['description'] = 'description';
        component['onSave']();

        expect(editorServiceSpy.updatedName).toBe('name');
        expect(editorServiceSpy.updatedDescription).toBe('description');
        expect(component.saveClicked.emit).toHaveBeenCalled();
    });

    it('should reset name and description when onReset is called', () => {
        editorServiceSpy.initializeMap.and.callFake(() => {
            editorServiceSpy.updatedName = 'reset name';
            editorServiceSpy.updatedDescription = 'reset description';
        });

        component['onReset']();

        expect(component['name']).toBe('reset name');
        expect(component['description']).toBe('reset description');
        expect(editorServiceSpy.updatedName).toBe('reset name');
        expect(editorServiceSpy.updatedDescription).toBe('reset description');
    });
});
