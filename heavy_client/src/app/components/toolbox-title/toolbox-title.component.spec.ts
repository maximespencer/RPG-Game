import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToolboxTitleComponent } from './toolbox-title.component';

describe('ToolboxTitleComponent', () => {
  let component: ToolboxTitleComponent;
  let fixture: ComponentFixture<ToolboxTitleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToolboxTitleComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ToolboxTitleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
