import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  PLATFORM_ID,
  ViewEncapsulation,
  effect,
  inject,
  input,
} from '@angular/core';
import { SvgAssetService } from '../../../services/svg-asset/svg-asset';

/**
 * Fetches and mounts external SVG assets inline so CSS custom properties apply directly.
 * Uses `ViewEncapsulation.None` with scoped selectors instead of deprecated `::ng-deep`.
 */
@Component({
  selector: 'app-inline-svg',
  template: '',
  styles: [
    `
      app-inline-svg {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }

      app-inline-svg > svg {
        display: block;
        pointer-events: none;
      }

      app-inline-svg.fit-svg > svg {
        width: 100%;
        height: 100%;
      }
    `,
  ],
  encapsulation: ViewEncapsulation.None,
  host: {
    '[class.fit-svg]': 'fit()',
  },
})
export class InlineSvg {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly svgAssetService = inject(SvgAssetService);
  private readonly platformId = inject(PLATFORM_ID);

  /** Relative URL of the SVG asset inside `public/`. */
  public readonly src = input.required<string>();

  /** Whether the mounted `<svg>` scales to fill its host container. */
  public readonly fit = input<boolean>(true);

  private loadToken = 0;

  constructor() {
    effect(() => {
      const src = this.src();
      if (!src) {
        this.hostRef.nativeElement.replaceChildren();
        return;
      }

      this.renderSvg(src);
    });
  }

  private renderSvg(src: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const token = ++this.loadToken;
    const cached = this.svgAssetService.getCached(src);
    if (cached !== undefined) {
      this.mountSvgText(cached);
      return;
    }

    this.svgAssetService
      .getSvg(src)
      .then((svgText) => {
        if (token === this.loadToken) {
          this.mountSvgText(svgText);
        }
      })
      .catch(() => {
        if (token === this.loadToken) {
          this.hostRef.nativeElement.replaceChildren();
        }
      });
  }

  private mountSvgText(svgText: string): void {
    const host = this.hostRef.nativeElement;
    if (!svgText) {
      host.replaceChildren();
      return;
    }

    const parsed = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const svgElement = parsed.documentElement;
    if (!svgElement || svgElement.tagName.toLowerCase() !== 'svg') {
      host.replaceChildren();
      return;
    }

    const imported = document.importNode(svgElement, true);
    host.replaceChildren(imported);
  }
}
