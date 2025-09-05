import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddMenuComponent } from './add-menu.component';

describe('AddMenuComponent', () => {
  let component: AddMenuComponent;
  let fixture: ComponentFixture<AddMenuComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddMenuComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(AddMenuComponent);
    component = fixture.componentInstance;
    component.type = 'handconf';
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have addMenu ElementRef', () => {
    expect(component.addMenu).toBeDefined();
  });
});
