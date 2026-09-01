import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { CreationPageComponent } from './creation-page.component';

describe('CreationPageComponent', () => {
  let component: CreationPageComponent;
  let fixture: ComponentFixture<CreationPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreationPageComponent,HttpClientTestingModule],
       providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({}) 
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CreationPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
