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

  it('should record flip and angle change for undo/redo on rotated graphemes', () => {
    (app as any).addMovementGraphemeWithUndo(10, 0, 0, 270, false);
    const index = (app as any).graphemesService.graphemes.length - 1;
    const grapheme = (app as any).graphemesService.graphemes[index];

    (app as any).toggleGraphemeFlipWithUndo(index);
    expect(grapheme.styleData.flipped).toBe(true);
    expect(grapheme.rotation).toBe(90);

    const undoCallbacks = (app as any).shortcutsService.getRegisteredCallbacks('undo');
    const redoCallbacks = (app as any).shortcutsService.getRegisteredCallbacks('redo');
    const fakeEvent = new KeyboardEvent('keydown');

    undoCallbacks[0](fakeEvent);
    expect(grapheme.styleData.flipped).toBe(false);
    expect(grapheme.rotation).toBe(270);

    redoCallbacks[0](fakeEvent);
    expect(grapheme.styleData.flipped).toBe(true);
    expect(grapheme.rotation).toBe(90);
  });

  it('should flip selected rotated graphemes visually horizontally and undo/redo cleanly', () => {
    (app as any).addMovementGraphemeWithUndo(10, 0, 0, 270, false);
    (app as any).selectOnlyLastGrapheme();
    const index = (app as any).mainSelection;
    const grapheme = (app as any).graphemesService.graphemes[index];

    (app as any).flipSelectedGraphemesWithUndo();
    expect(grapheme.styleData.flipped).toBe(true);
    expect(grapheme.rotation).toBe(90);

    const undoCallbacks = (app as any).shortcutsService.getRegisteredCallbacks('undo');
    const redoCallbacks = (app as any).shortcutsService.getRegisteredCallbacks('redo');
    const fakeEvent = new KeyboardEvent('keydown');

    undoCallbacks[0](fakeEvent);
    expect(grapheme.styleData.flipped).toBe(false);
    expect(grapheme.rotation).toBe(270);

    redoCallbacks[0](fakeEvent);
    expect(grapheme.styleData.flipped).toBe(true);
    expect(grapheme.rotation).toBe(90);
  });
});
