import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { OBJECT_IMAGES_PATHS } from '@app/utils/object-image-paths';
import { TILE_IMAGES_PATH } from '@app/utils/tile-image-paths';
import { objectDescriptions } from '@common/constants/object-descriptions.consts';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { TileComponent } from './tile.component';
import SpyObj = jasmine.SpyObj;

describe('TileComponent', () => {
    let component: TileComponent;
    let fixture: ComponentFixture<TileComponent>;
    let httpMock: HttpTestingController;
    let tileApplicationServiceSpy: SpyObj<TileApplicationService>;
    let objectItemServiceSpy: SpyObj<ObjectItemService>;

    beforeEach(async () => {
        tileApplicationServiceSpy = jasmine.createSpyObj('TileApplicationService', ['removeTileItem']);
        objectItemServiceSpy = jasmine.createSpyObj('ObjectItemService', ['getObjectImage', 'getObjectDescription']);

        await TestBed.configureTestingModule({
            imports: [TileComponent],
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: TileApplicationService, useValue: tileApplicationServiceSpy },
                { provide: ObjectItemService, useValue: objectItemServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        httpMock = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(TileComponent);
        component = fixture.componentInstance;
        component.tile = { type: TileType.Sky, position: { x: 0, y: 0 }, item: null };

        fixture.detectChanges();
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('getItemImage', () => {
        it('should return imagePathSanctuary if tile.item.imagePathSanctuary exists', () => {
            const sanctuaryPath = OBJECT_IMAGES_PATHS.HealingSanctuary;
            component.tile.item = {
                type: ObjectType.HealingSanctuary,
                imagePathSanctuary: sanctuaryPath,
            };

            const result = component.getItemImage();
            expect(result).toBe(sanctuaryPath);
        });

        it('should call getObjectImage from objectItemService if tile has an item without imagePathSanctuary', () => {
            component.tile.item = { type: ObjectType.Flag };
            objectItemServiceSpy.getObjectImage.and.returnValue(OBJECT_IMAGES_PATHS.Flag);

            const result = component.getItemImage();

            expect(objectItemServiceSpy.getObjectImage).toHaveBeenCalledWith(ObjectType.Flag);
            expect(result).toBe(OBJECT_IMAGES_PATHS.Flag);
        });

        it('should not call getObjectImage if tile has no item', () => {
            component.tile.item = null;

            const result = component.getItemImage();
            expect(result).toEqual(TILE_IMAGES_PATH.Sky); // basic tile
            expect(objectItemServiceSpy.getObjectImage).not.toHaveBeenCalled();
        });
    });

    describe('getItemDescription', () => {
        it('should return description if tile has an item', () => {
            component.tile.item = { type: ObjectType.Flag };
            objectItemServiceSpy.getObjectDescription.and.returnValue(objectDescriptions.Flag);

            const result = component.getItemDescription();

            expect(objectItemServiceSpy.getObjectDescription).toHaveBeenCalledWith(ObjectType.Flag);
            expect(result).toBe(objectDescriptions.Flag);
        });

        it('should return undefined if tile has no item', () => {
            const result = component.getItemDescription();

            expect(result).toBeUndefined();
            expect(objectItemServiceSpy.getObjectDescription).not.toHaveBeenCalled();
        });
    });

    describe('getDragItemImage', () => {
        it('should return the object image when tile has an item', () => {
            component.tile.item = { type: ObjectType.Flag };
            objectItemServiceSpy.getObjectImage.and.returnValue(OBJECT_IMAGES_PATHS.Flag);

            const result = component.getDragItemImage();

            expect(objectItemServiceSpy.getObjectImage).toHaveBeenCalledWith(ObjectType.Flag);
            expect(result).toBe(OBJECT_IMAGES_PATHS.Flag);
        });

        it('should return undefined when tile has no item', () => {
            const result = component.getDragItemImage();

            expect(result).toBeUndefined();
            expect(objectItemServiceSpy.getObjectImage).not.toHaveBeenCalled();
        });
    });
});
