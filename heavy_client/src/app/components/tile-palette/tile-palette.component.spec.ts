import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { TileType } from '@common/enums/tile-type.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { TilePaletteComponent } from './tile-palette.component';
import SpyObj = jasmine.SpyObj;

describe('TilePaletteComponent', () => {
    let component: TilePaletteComponent;
    let fixture: ComponentFixture<TilePaletteComponent>;
    let tileApplicationServiceSpy: SpyObj<TileApplicationService>;
    let httpMock: HttpTestingController;

    beforeEach(async () => {
        const activeTileSubject = new BehaviorSubject<TileType | null>(null);
        tileApplicationServiceSpy = jasmine.createSpyObj('TileApplicationService', ['setActiveTile'], {
            selectedTileType$: activeTileSubject.asObservable(),
        });

        tileApplicationServiceSpy.setActiveTile.and.callFake((activeTile: TileType) => {
            activeTileSubject.next(activeTile);
        });

        await TestBed.configureTestingModule({
            imports: [TilePaletteComponent],
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: TileApplicationService, useValue: tileApplicationServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();
        httpMock = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(TilePaletteComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });
    afterEach(() => {
        httpMock.verify();
    });
    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should set activeTile to the type of the selected tile', () => {
        component['selectTile'](TileType.Ice);
        expect(tileApplicationServiceSpy.setActiveTile).toHaveBeenCalledWith(TileType.Ice);
        expect(component['activeTile']).toEqual(TileType.Ice);
    });

    it('should set activeTile to null click on already selected tile', () => {
        component['activeTile'] = TileType.Moon;
        component['selectTile'](TileType.Moon);
        expect(tileApplicationServiceSpy.setActiveTile).toHaveBeenCalledWith(null);
        expect(component['activeTile']).toBeNull();
    });

    it('should check if active tile matches selected tile', () => {
        component['activeTile'] = TileType.Ice;
        expect(component['isTileSelected'](TileType.Moon)).toBe(false);
        expect(component['isTileSelected'](TileType.Ice)).toBe(true);
    });
});
