import { TestBed } from '@angular/core/testing';
import { ShortcutsService } from './shortcuts';

describe('ShortcutsService', () => {
  let service: ShortcutsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ShortcutsService);
  });

  it('should register, reject duplicate callbacks, invoke multiple callbacks, and unregister', () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    expect(service.register('undo', cb1)).toBe(true);
    expect(service.register('undo', cb1)).toBe(false);
    expect(service.register('undo', cb2)).toBe(true);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(1);

    expect(service.unregister('undo', cb1)).toBe(true);
    expect(service.unregister('undo', cb1)).toBe(false);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(2);
  });

  it('should support addCombo, removeCombo, getCombo, and getDescription', () => {
    expect(service.getDescription('export')).toBe('Exportar');
    expect(service.getCombo('export')).toContain('ctrl+e');

    expect(service.addCombo('export', 'Ctrl+S')).toBe(true);
    expect(service.addCombo('export', 'ctrl+s')).toBe(false);

    const cb = vi.fn();
    service.register('export', cb);
    service.handleKeydown(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    expect(cb).toHaveBeenCalledTimes(1);

    expect(service.removeCombo('export', 'CTRL+S')).toBe(true);
    expect(service.removeCombo('export', 'ctrl+s')).toBe(false);
    service.handleKeydown(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('should match modifiers strictly without cross-firing and support numpad/escape codes', () => {
    const undo = vi.fn();
    const redo = vi.fn();
    const add = vi.fn();
    const cancel = vi.fn();
    const zoomIn = vi.fn();
    const zoomOut = vi.fn();
    const lookAt = vi.fn();

    service.register('undo', undo);
    service.register('redo', redo);
    service.register('add', add);
    service.register('cancel', cancel);
    service.register('zoomIn', zoomIn);
    service.register('zoomOut', zoomOut);
    service.register('lookAtGrapheme', lookAt);

    // Ctrl+Shift+Z triggers redo, NOT undo.
    service.handleKeydown(new KeyboardEvent('keydown', { key: 'Z', ctrlKey: true, shiftKey: true }));
    expect(redo).toHaveBeenCalledTimes(1);
    expect(undo).not.toHaveBeenCalled();

    // Command+Z (metaKey) triggers undo.
    service.handleKeydown(new KeyboardEvent('keydown', { key: 'z', metaKey: true }));
    expect(undo).toHaveBeenCalledTimes(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'A', shiftKey: true }));
    expect(add).toHaveBeenCalledTimes(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cancel).toHaveBeenCalledTimes(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: '+', code: 'NumpadAdd', ctrlKey: true }));
    expect(zoomIn).toHaveBeenCalledTimes(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: '-', code: 'NumpadSubtract', ctrlKey: true }));
    expect(zoomOut).toHaveBeenCalledTimes(1);

    service.handleKeydown(new KeyboardEvent('keydown', { key: '.', code: 'NumpadDecimal' }));
    expect(lookAt).toHaveBeenCalledTimes(1);
  });

  it('should ignore keyboard events from form inputs and contentEditable elements', () => {
    const cb = vi.fn();
    service.register('move', cb);

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    const div = document.createElement('div');

    for (const target of [input, textarea, select, editable]) {
      const event = new KeyboardEvent('keydown', { key: 'g' });
      Object.defineProperty(event, 'target', { value: target });
      service.handleKeydown(event);
    }
    expect(cb).not.toHaveBeenCalled();

    const allowedEvent = new KeyboardEvent('keydown', { key: 'g' });
    Object.defineProperty(allowedEvent, 'target', { value: div });
    service.handleKeydown(allowedEvent);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
