import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root',
})
export class SvgAssetService {
  private readonly cache = new Map<string, string>();
  private readonly pending = new Map<string, Promise<string>>();

  constructor(@Inject(PLATFORM_ID) private readonly platformId: object) {}

  public getCached(src: string): string | undefined {
    return this.cache.get(src);
  }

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
      .catch((error) => {
        this.pending.delete(src);
        throw error;
      });

    this.pending.set(src, promise);
    return promise;
  }

  public preload(srcs: string[]): Promise<void> {
    const unique = Array.from(new Set(srcs));
    return Promise.all(unique.map((src) => this.getSvg(src))).then(() => undefined);
  }
}
