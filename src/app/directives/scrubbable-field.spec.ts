import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScrubbableField } from './scrubbable-field';

@Component({
  imports: [ScrubbableField],
  template: `
    <div
    class="field"
    appScrubbableField
    [scrubDisabled]="disabled()"
    (scrubStart)="started.set(true)"
    (scrubDelta)="lastDelta.set($event)"
    (scrubEnd)="ended.set(true)"
    >
      <input type="number" aria-label="X" />
    </div>
  `,
})
class ScrubHost {
  protected readonly disabled = signal(false);
  protected readonly started = signal(false);
  protected readonly lastDelta = signal(0);
  protected readonly ended = signal(false);
}

describe('ScrubbableField', () => {
  it('should emit scrub deltas when dragged beyond threshold', () => {
    const fixture = TestBed.createComponent(ScrubHost);
    fixture.detectChanges();
    const field: HTMLElement = fixture.nativeElement.querySelector('.field');

    field.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, button: 0, bubbles: true }));
    field.dispatchEvent(new MouseEvent('pointermove', { clientX: 80, bubbles: true }));
    field.dispatchEvent(new MouseEvent('pointerup', { clientX: 80, button: 0, bubbles: true }));

    expect(fixture.componentInstance['started']()).toBe(true);
    expect(fixture.componentInstance['lastDelta']()).toBe(30);
    expect(fixture.componentInstance['ended']()).toBe(true);
  });

  it('should do nothing when scrubDisabled is true', () => {
    const fixture = TestBed.createComponent(ScrubHost);
    fixture.componentInstance['disabled'].set(true);
    fixture.detectChanges();
    const field: HTMLElement = fixture.nativeElement.querySelector('.field');

    field.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, button: 0, bubbles: true }));
    field.dispatchEvent(new MouseEvent('pointermove', { clientX: 80, bubbles: true }));
    field.dispatchEvent(new MouseEvent('pointerup', { clientX: 80, button: 0, bubbles: true }));

    expect(fixture.componentInstance['started']()).toBe(false);
  });
});
