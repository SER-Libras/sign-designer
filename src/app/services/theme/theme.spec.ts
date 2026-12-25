import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { ThemeService } from './theme';

describe('ThemeService', () => {
  let listeners: ((event: MediaQueryListEvent) => void)[];
  let mockMatches: boolean;
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    listeners = [];
    mockMatches = false;
    originalMatchMedia = window.matchMedia;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({
        get matches() {
          return mockMatches;
        },
        media: '(prefers-color-scheme: dark)',
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners.push(listener);
        },
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners = listeners.filter((item) => item !== listener);
        },
      }),
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    delete document.documentElement.dataset['theme'];
    document.documentElement.style.removeProperty('color-scheme');
  });

  it('should detect initial dark system preference and apply data-theme', () => {
    mockMatches = true;
    TestBed.configureTestingModule({});
    const service = TestBed.inject(ThemeService);
    TestBed.tick();

    expect(service.systemTheme()).toBe('dark');
    expect(service.activeTheme()).toBe('dark');
    expect(TestBed.inject(DOCUMENT).documentElement.dataset['theme']).toBe('dark');
  });

  it('should allow overriding theme preference and reverting to system', () => {
    mockMatches = false;
    TestBed.configureTestingModule({});
    const service = TestBed.inject(ThemeService);
    TestBed.tick();

    expect(service.activeTheme()).toBe('light');

    service.setPreference('dark');
    TestBed.tick();
    expect(service.activeTheme()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    mockMatches = true;
    for (const listener of listeners) {
      listener({ matches: true } as MediaQueryListEvent);
    }
    TestBed.tick();
    expect(service.systemTheme()).toBe('dark');

    service.setPreference('light');
    TestBed.tick();
    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    service.setPreference('system');
    TestBed.tick();
    expect(service.activeTheme()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
