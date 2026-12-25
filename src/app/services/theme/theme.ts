import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  PLATFORM_ID,
  Service,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

export const SUPPORTED_THEMES = ['light', 'dark'] as const;
export type ThemeName = (typeof SUPPORTED_THEMES)[number];
export type ThemePreference = 'system' | ThemeName;

/**
 * Manages the active visual theme of the application.
 * Automatically tracks browser `prefers-color-scheme` and exposes an override preference
 * so future settings UIs and additional themes can plug in cleanly.
 */
@Service()
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  /** OS/browser theme detected via `(prefers-color-scheme: dark)`. */
  public readonly systemTheme = signal<ThemeName>('light');

  /** User theme preference (`'system'` follows the browser; an explicit `ThemeName` overrides it). */
  public readonly preference = signal<ThemePreference>('system');

  /** Effective theme currently applied to the document root. */
  public readonly activeTheme = computed<ThemeName>(() => {
    const preference = this.preference();
    return preference === 'system' ? this.systemTheme() : preference;
  });

  constructor() {
    if (isPlatformBrowser(this.platformId) && typeof window.matchMedia === 'function') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemTheme.set(mediaQuery.matches ? 'dark' : 'light');

      const onChange = (event: MediaQueryListEvent): void => {
        this.systemTheme.set(event.matches ? 'dark' : 'light');
      };

      mediaQuery.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener('change', onChange);
      });
    }

    effect(() => {
      const theme = this.activeTheme();
      if (isPlatformBrowser(this.platformId)) {
        this.document.documentElement.dataset['theme'] = theme;
        this.document.documentElement.style.colorScheme = theme;
      }
    });
  }

  /**
   * Sets or overrides the theme preference.
   *
   * @param preference `'system'` to follow the OS preference, or an explicit theme name.
   */
  public setPreference(preference: ThemePreference): void {
    this.preference.set(preference);
  }
}
