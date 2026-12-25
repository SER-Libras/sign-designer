import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme';

describe('ThemeService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete document.documentElement.dataset['theme'];
    document.documentElement.style.removeProperty('color-scheme');
  });

  it('should follow matchMedia changes in system mode and honor explicit overrides', () => {
    const listeners: ((event: MediaQueryListEvent) => void)[] = [];
    const addListener = vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
      listeners.push(cb);
    });
    const removeListener = vi.fn();

    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      media: '(prefers-color-scheme: dark)',
      addEventListener: addListener,
      removeEventListener: removeListener,
    })));

    TestBed.configureTestingModule({});
    const service = TestBed.inject(ThemeService);
    TestBed.tick();

    expect(service.systemTheme()).toBe('dark');
    expect(service.activeTheme()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    // Explicit override ignores OS theme changes.
    service.setPreference('light');
    TestBed.tick();
    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    listeners[0]?.({ matches: true } as MediaQueryListEvent);
    TestBed.tick();
    expect(service.activeTheme()).toBe('light');

    // Returning to system tracks OS changes again.
    listeners[0]?.({ matches: false } as MediaQueryListEvent);
    service.setPreference('system');
    TestBed.tick();
    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    TestBed.resetTestingModule();
    expect(removeListener).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('should initialize safely under SSR without touching document theme attributes', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    });
    const service = TestBed.inject(ThemeService);
    TestBed.tick();

    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });
});
