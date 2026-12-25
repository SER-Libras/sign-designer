import { TestBed } from '@angular/core/testing';
import { AddTypeMenu } from './add-type-menu';

describe('AddTypeMenu', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should emit plane directly when clicking Plano', () => {
    const fixture = TestBed.createComponent(AddTypeMenu);
    let emitted: { category: string, id: number } | undefined;
    fixture.componentInstance.itemSelected.subscribe((value) => {
      emitted = value;
    });
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const planeButton = buttons.find((button) => button.textContent?.includes('Plano'));
    expect(planeButton).toBeTruthy();

    planeButton!.click();
    expect(emitted).toEqual({ category: 'plane', id: -1 });
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeNull();
  });

  it('should open submenu on click and forward itemSelected', () => {
    const fixture = TestBed.createComponent(AddTypeMenu);
    let emitted: { category: string, id: number } | undefined;
    fixture.componentInstance.itemSelected.subscribe((value) => {
      emitted = value;
    });
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const handconfButton = buttons.find((button) => button.textContent?.includes('Configuração de Mão'))!;
    handconfButton.click();
    fixture.detectChanges();

    const subItem: HTMLButtonElement = fixture.nativeElement.querySelector('app-add-grapheme-menu button');
    expect(subItem).toBeTruthy();
    subItem.click();
    expect(emitted?.category).toBe('handconf');
  });

  it('should open submenu after 50ms hover-intent and cancel on mouseleave', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(AddTypeMenu);
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const movementButton = buttons.find((button) => button.textContent?.includes('Movimento'))!;

    movementButton.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    vi.advanceTimersByTime(30);
    movementButton.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    vi.advanceTimersByTime(50);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeNull();

    movementButton.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    vi.advanceTimersByTime(60);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeTruthy();
  });

  it('should open and close submenu with ArrowRight and ArrowLeft', () => {
    const fixture = TestBed.createComponent(AddTypeMenu);
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const locButton = buttons.find((button) => button.textContent?.includes('Locação'))!;

    locButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeTruthy();

    locButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeNull();
  });

  it('should position submenu right, left, or clamped depending on viewport space', () => {
    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 600, configurable: true });

    const fixture = TestBed.createComponent(AddTypeMenu);
    fixture.detectChanges();
    const menuEl: HTMLElement = fixture.nativeElement.querySelector('.add-type-menu');
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const locButton = buttons.find((button) => button.textContent?.includes('Locação'))!;

    // Fits on right (100 + 200 + 250 = 550 <= 600).
    vi.spyOn(menuEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 200, 400));
    locButton.click();
    fixture.detectChanges();
    let sub: HTMLElement = fixture.nativeElement.querySelector('app-add-grapheme-menu');
    expect(sub.style.left).toBe('200px');

    // Flips to left (400 + 200 + 250 > 600, 400 - 250 > 0).
    vi.spyOn(menuEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 0, 200, 400));
    locButton.click();
    fixture.detectChanges();
    sub = fixture.nativeElement.querySelector('app-add-grapheme-menu');
    expect(sub.style.right).toBe('100%');

    // Clamped to viewport edge (200 + 300 + 250 > 600 and 200 - 250 <= 0).
    vi.spyOn(menuEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 0, 300, 400));
    locButton.click();
    fixture.detectChanges();
    sub = fixture.nativeElement.querySelector('app-add-grapheme-menu');
    expect(sub.style.right).toBe('-100px');

    Object.defineProperty(window, 'innerWidth', { value: originalInnerWidth, configurable: true });
  });
});
