import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, Service, inject } from '@angular/core';

/**
 * Fetches and caches compiled SVG markup strings with in-flight request deduplication
 * and SSR-safe browser guards.
 */
@Service()
export class SvgAssetService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly cache = new Map<string, string>();
  private readonly pending = new Map<string, Promise<string>>();

  /**
   * Returns cached SVG markup synchronously if already fetched.
   *
   * @param src Relative asset URL inside `public/`.
   * @returns Cached markup string, or `undefined` if not yet cached.
   */
  public getCached(src: string): string | undefined {
    return this.cache.get(src);
  }

  /**
   * Fetches and caches SVG markup from `src`, deduplicating concurrent requests.
   *
   * @param src Relative asset URL inside `public/`.
   * @returns Promise resolving to the SVG markup text (empty string during SSR).
   * @throws If the network fetch returns a non-OK status.
   */
  public getSvg(src: string): Promise<string> {
    if (!isPlatformBrowser(this.platformId)) {
      return Promise.resolve('');
    }

    const cached = this.cache.get(src);
    if (cached !== undefined) {
      return Promise.resolve(cached);
    }

    const inflight = this.pending.get(src);
    if (inflight) {
      return inflight;
    }

    const promise = fetch(src)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load SVG asset "${src}": HTTP ${response.status}`);
        }

        return response.text();
      })
      .then((text) => {
        this.cache.set(src, text);
        this.pending.delete(src);
        return text;
      })
      .catch((error: unknown) => {
        this.pending.delete(src);
        throw error;
      });

    this.pending.set(src, promise);
    return promise;
  }

  /**
   * Preloads a batch of SVG asset URLs into the cache.
   *
   * @param srcs Asset URLs to fetch (duplicates are ignored).
   * @returns Promise resolving when all assets have finished loading.
   */
  public preload(srcs: readonly string[]): Promise<void> {
    const unique = Array.from(new Set(srcs));
    return Promise.all(unique.map((src) => this.getSvg(src))).then(() => undefined);
  }

  /**
   * Seeds the cache directly (useful for testing).
   *
   * @param src Asset URL key.
   * @param markup Raw SVG markup text.
   */
  public seedCache(src: string, markup: string): void {
    this.cache.set(src, markup);
  }
}
