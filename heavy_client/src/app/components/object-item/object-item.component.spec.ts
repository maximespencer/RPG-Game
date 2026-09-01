import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ObjectType } from '@common/enums/object-type.enum';
import { ObjectItemComponent } from './object-item.component';

describe('ObjectItemComponent', () => {
    let component: ObjectItemComponent;
    let fixture: ComponentFixture<ObjectItemComponent>;
    let httpMock: HttpTestingController;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ObjectItemComponent],
            providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]

        })
            .compileComponents();
        httpMock = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(ObjectItemComponent);
        component = fixture.componentInstance;

        component.objectItem = { type: ObjectType.HealingSanctuary };

        fixture.detectChanges();
    });
    afterEach(() => {
        httpMock.verify();
    });
    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
