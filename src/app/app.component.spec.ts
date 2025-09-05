import { TestBed, ComponentFixture } from '@angular/core/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  let app: AppComponent;
  let fixture: ComponentFixture<AppComponent>;
  
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    app = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the app', () => {
    expect(app).toBeTruthy();
  });

  it(`should have the 'ser-libras-sign-designer' title`, () => {
    expect(app.title).toEqual('ser-libras-sign-designer');
  });

  it('should have designerCanvas ElementRef', () => {
    expect(app.designerCanvas).toBeDefined();
  });

  it('should have addGraphemeButton ElementRef', () => {
    expect(app.addGraphemeButton).toBeDefined();
  });

  it('should have addTypeMenu ElementRef', () => {
    (app as any).openAddGraphemeMenu();
    fixture.detectChanges();
    
    expect(app.addTypeMenu).toBeDefined();
  });

  it('should have addAttachMenu ElementRef', () => {
    (app as any).openAddAttachMenu();
    fixture.detectChanges();
    
    expect(app.addAttachMenu).toBeDefined();
  });

  it('should have mainSelectionBoundingBox ElementRef', () => {
    (app as any).addHandconfGraphemeWithUndo(1);
    (app as any).selectOnlyLastGrapheme();
    fixture.detectChanges();
    
    expect(app.mainSelectionBoundingBox).toBeDefined();
  });

  it('should have addAttachToolbarButton ElementRef', () => {   
    (app as any).graphemesService.addHeadGrapheme();
    (app as any).selectOnlyLastGrapheme();
    fixture.detectChanges();
    
    expect(app.addAttachToolbarButton).toBeDefined();
  });

  it('should have panelLayerAddAttachButtons QueryList', () => {
    expect(app.panelLayerAddAttachButtons).toBeDefined();
  });
});
