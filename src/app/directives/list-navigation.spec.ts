import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ListNavigation } from './list-navigation';

@Component({
  imports: [ListNavigation],
  template: `
    <div role="list" appListNavigation>
      <div data-nav-item>
        <button id="b1" type="button" data-nav-main>One</button>
      </div>
      <div data-nav-item>
        <button id="b2" type="button" data-nav-main>Two</button>
      </div>
      <div data-nav-item>
        <button id="b3" type="button" data-nav-main>Three</button>
      </div>
    </div>
  `,
})
class ListNavHost {
}

describe('ListNavigation', () => {
  it('should navigate across items with ArrowDown, ArrowUp, Home, and End', () => {
    const fixture = TestBed.createComponent(ListNavHost);
    fixture.detectChanges();
    const b1: HTMLButtonElement = fixture.nativeElement.querySelector('#b1');
    const b2: HTMLButtonElement = fixture.nativeElement.querySelector('#b2');
    const b3: HTMLButtonElement = fixture.nativeElement.querySelector('#b3');

    b1.focus();
    b1.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(b2);

    b2.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(b3);

    b3.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(b1);

    b2.focus();
    b2.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(b1);
  });
});
