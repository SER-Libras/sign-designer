import { TestBed } from '@angular/core/testing';
import { ShortcutsService } from './shortcuts';

describe('ShortcutsService', () => {
  let service: ShortcutsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ShortcutsService);
  });

  it('should match modifier combos and ignore events inside input elements', () => {
    let undoCount = 0;
    const cb = () => {
      undoCount++;
    };

    service.register('undo', cb);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    expect(undoCount).toBe(1);

    const input = document.createElement('input');
    const ignoredEvent = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true });
    Object.defineProperty(ignoredEvent, 'target', { value: input });
    service.handleKeydown(ignoredEvent);
    expect(undoCount).toBe(1);

    service.unregister('undo', cb);
    service.handleKeydown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    expect(undoCount).toBe(1);
  });

  it('should distinguish shift+a from plain a and support numpad codes', () => {
    let addCalls = 0;
    let selectAllCalls = 0;
    let lookAtCalls = 0;

    service.register('add', () => addCalls++);
    service.register('selectAll', () => selectAllCalls++);
    service.register('lookAtGrapheme', () => lookAtCalls++);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'A', shiftKey: true }));
    expect(addCalls).toBe(1);
    expect(selectAllCalls).toBe(0);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'a' }));
    expect(selectAllCalls).toBe(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: '.', code: 'NumpadDecimal' }));
    expect(lookAtCalls).toBe(1);
  });
});
