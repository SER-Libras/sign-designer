import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  SimpleChanges,
  Inject,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SvgAssetService } from '../../services/svg-asset.service';

@Component({
  selector: 'app-inline-svg',
  standalone: true,
  template: '',
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }

      :host ::ng-deep svg {
        display: block;
        pointer-events: none;
      }

      :host(.fit-svg) ::ng-deep svg {
        width: 100%;
        height: 100%;
      }
    `,
  ],
  host: {
    '[class.fit-svg]': 'fit',
  },
})
export class InlineSvgComponent implements OnChanges {
  @Input({ required: true }) src!: string;
  @Input() fit: boolean = true;

  private loadToken = 0;

  constructor(
    private readonly el: ElementRef<HTMLElement>,
    private readonly svgAssetService: SvgAssetService,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['src'] && this.src) {
      this.renderSvg(this.src);
    }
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
          this.el.nativeElement.replaceChildren();
        }
      });
  }

  private mountSvgText(svgText: string): void {
    const host = this.el.nativeElement;
    if (!svgText) {
      host.replaceChildren();
      return;
    }

    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const svgEl = doc.documentElement;
    if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
      host.replaceChildren();
      return;
    }

    const imported = document.importNode(svgEl, true);
    host.replaceChildren(imported);
  }
}
