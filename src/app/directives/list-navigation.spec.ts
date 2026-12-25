import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ListNavigation } from './list-navigation';

@Component({
  imports: [ListNavigation],
  template: `
    <div role="list" appListNavigation>
      <div data-nav-item>
        <button type="button" class="r0-main" data-nav-col="a" data-nav-main>R0 A</button>
        <button type="button" class="r0-b" data-nav-col="b">R0 B</button>
      </div>
      <div data-nav-item>
        <button type="button" class="r1-main" data-nav-col="a" data-nav-main>R1 A</button>
        <button type="button" class="r1-b" data-nav-col="b" disabled>R1 B disabled</button>
      </div>
      <div data-nav-item>
        <button type="button" class="r2-first">R2 First</button>
        <button type="button" class="r2-main" data-nav-col="a" data-nav-main>R2 A</button>
        <button type="button" class="r2-b" data-nav-col="b">R2 B</button>
      </div>
    </div>
  `,
})
class ListNavHost {
}

describe('ListNavigation', () => {
  it('should navigate rows with ArrowDown/ArrowUp/Home/End, preserve columns, and skip disabled buttons', () => {
    const fixture = TestBed.createComponent(ListNavHost);
    fixture.detectChanges();

    const r0Main: HTMLButtonElement = fixture.nativeElement.querySelector('.r0-main');
    const r0B: HTMLButtonElement = fixture.nativeElement.querySelector('.r0-b');
    const r1Main: HTMLButtonElement = fixture.nativeElement.querySelector('.r1-main');
    const r2Main: HTMLButtonElement = fixture.nativeElement.querySelector('.r2-main');

    r0B.focus();

    // Row 1 col b is disabled, so ArrowDown falls back to data-nav-main in row 1.
    r0B.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r1Main);

    // ArrowDown preserves col "a".
    r1Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r2Main);

    // ArrowDown at bottom row stays put without throwing.
    r2Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r2Main);

    // Home jumps to first row main button.
    r2Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r0Main);

    // ArrowUp at top row stays put.
    r0Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r0Main);

    // End jumps to last row main button.
    r0Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r2Main);

    // ArrowUp moves back to row 1 main.
    r2Main.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(r1Main);
  });

  it('should ignore modified or already prevented keydown events', () => {
    const fixture = TestBed.createComponent(ListNavHost);
    fixture.detectChanges();

    const r0Main: HTMLButtonElement = fixture.nativeElement.querySelector('.r0-main');
    r0Main.focus();

    for (const init of [
      { key: 'ArrowDown', ctrlKey: true },
      { key: 'ArrowDown', shiftKey: true },
      { key: 'ArrowDown', altKey: true },
      { key: 'ArrowDown', metaKey: true },
    ]) {
      r0Main.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(r0Main);
    }

    const prevented = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    prevented.preventDefault();
    r0Main.dispatchEvent(prevented);
    expect(document.activeElement).toBe(r0Main);
  });
});
