import { TestBed } from '@angular/core/testing';
import { ResizablePanel } from './resizable-panel';

describe('ResizablePanel', () => {
  it('should toggle hidden state when clicking the collapse button', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.show-panel-button');
    expect(fixture.componentInstance.hidden()).toBe(false);

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.hidden()).toBe(true);

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.hidden()).toBe(false);
  });

  it('should use relative percentage units instead of hardcoded pixels', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement.querySelector('.layout-root');
    const panelSize = root.style.getPropertyValue('--panel-size');
    expect(panelSize.endsWith('%')).toBe(true);
    expect(panelSize.endsWith('px')).toBe(false);
  });
});
