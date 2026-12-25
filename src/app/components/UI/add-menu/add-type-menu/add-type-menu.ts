import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ListNavigation } from '../../../../directives/list-navigation';
import { type AddMenuCategory } from '../../../../services/grapheme-specs/grapheme.interface';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';
import { AddGraphemeMenu, type GraphemeAddSelection } from '../add-grapheme-menu/add-grapheme-menu';

interface AddTypeOption {
  readonly name: string,
  readonly category: Exclude<AddMenuCategory, 'attach'>,
  readonly iconSrc: string,
  readonly hasSubMenu: boolean,
}

/**
 * Top-level grapheme category menu with 50ms hover-intent submenu opening and keyboard navigation.
 */
@Component({
  selector: 'app-add-type-menu',
  imports: [AddGraphemeMenu, InlineSvg, ListNavigation],
  templateUrl: './add-type-menu.html',
  styleUrl: './add-type-menu.scss',
})
export class AddTypeMenu {
  private readonly destroyRef = inject(DestroyRef);
  private readonly menuRef = viewChild<ElementRef<HTMLElement>>('addTypeMenu');

  /** Width of the top-level menu container. */
  public readonly width = input<string>('300px');

  /** Emitted when the user picks a grapheme (or directly clicks `Plano`). */
  public readonly itemSelected = output<GraphemeAddSelection>();

  protected readonly activeCategory = signal<Exclude<AddMenuCategory, 'attach' | 'plane'> | null>(null);
  protected readonly subMenuWidthPx = 250;
  protected readonly subMenuHeightPx = signal<number>(750);
  protected readonly subMenuTop = signal<string>('0px');
  protected readonly subMenuLeft = signal<string>('auto');
  protected readonly subMenuRight = signal<string>('auto');

  protected readonly options: readonly AddTypeOption[] = [
    {
      name: 'Locação',
      category: 'location',
      iconSrc: 'params/location/02.svg',
      hasSubMenu: true,
    },
    {
      name: 'Configuração de Mão',
      category: 'handconf',
      iconSrc: 'params/handconf/14.svg',
      hasSubMenu: true,
    },
    {
      name: 'Movimento',
      category: 'movement',
      iconSrc: 'params/movement/07.svg',
      hasSubMenu: true,
    },
    {
      name: 'Plano',
      category: 'plane',
      iconSrc: 'params/plane/plane.svg',
      hasSubMenu: false,
    },
    {
      name: 'Expressão Facial',
      category: 'faceexp',
      iconSrc: 'params/precomposed/faceexp/02.svg',
      hasSubMenu: true,
    },
  ];

  private hoverTimeoutId: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearHoverTimeout();
    });
  }

  protected onItemFocus(event: FocusEvent, option: AddTypeOption): void {
    if (!option.hasSubMenu) {
      return;
    }

    const row = (event.currentTarget as HTMLElement | null)?.closest('.add-type-row');
    const targetTop = row?.getBoundingClientRect().top ?? 0;
    this.subMenuHeightPx.set(Math.max(200, window.innerHeight - targetTop));
    this.openSubMenu(option.category as Exclude<AddMenuCategory, 'attach' | 'plane'>);
  }

  protected onItemClick(event: Event, option: AddTypeOption): void {
    if (!option.hasSubMenu) {
      this.itemSelected.emit({ category: 'plane', id: -1 });
      return;
    }

    const row = (event.currentTarget as HTMLElement | null)?.closest('.add-type-row');
    const targetTop = row?.getBoundingClientRect().top ?? 0;
    this.subMenuHeightPx.set(Math.max(200, window.innerHeight - targetTop));
    this.openSubMenu(option.category as Exclude<AddMenuCategory, 'attach' | 'plane'>);
  }

  protected onItemHover(event: MouseEvent, option: AddTypeOption): void {
    this.clearHoverTimeout();
    if (!option.hasSubMenu) {
      return;
    }

    const row = (event.currentTarget as HTMLElement | null)?.closest('.add-type-row');
    const targetTop = row?.getBoundingClientRect().top ?? 0;
    this.subMenuHeightPx.set(Math.max(200, window.innerHeight - targetTop));

    const category = option.category as Exclude<AddMenuCategory, 'attach' | 'plane'>;
    if (this.activeCategory() !== category) {
      this.hoverTimeoutId = window.setTimeout(() => {
        this.openSubMenu(category);
      }, 50);
    }
  }

  protected onItemLeave(): void {
    this.clearHoverTimeout();
  }

  protected onItemKeyDown(event: KeyboardEvent, option: AddTypeOption): void {
    if (event.key === 'ArrowRight' && option.hasSubMenu) {
      event.preventDefault();
      this.onItemClick(event, option);
    } else if (event.key === 'ArrowLeft' && this.activeCategory() !== null) {
      event.preventDefault();
      this.activeCategory.set(null);
    }
  }

  protected onSubMenuSelect(selection: GraphemeAddSelection): void {
    this.itemSelected.emit(selection);
  }

  private openSubMenu(category: Exclude<AddMenuCategory, 'attach' | 'plane'>): void {
    this.activeCategory.set(category);
    this.subMenuTop.set('0px');

    const menuElement = this.menuRef()?.nativeElement;
    if (!menuElement) {
      return;
    }

    const rect = menuElement.getBoundingClientRect();
    if (rect.right + this.subMenuWidthPx <= window.innerWidth) {
      this.subMenuRight.set('auto');
      this.subMenuLeft.set(`${rect.width}px`);
    } else if (rect.left - this.subMenuWidthPx > 0) {
      this.subMenuRight.set('100%');
      this.subMenuLeft.set('auto');
    } else {
      this.subMenuRight.set(`${rect.right - window.innerWidth}px`);
      this.subMenuLeft.set('auto');
    }
  }

  private clearHoverTimeout(): void {
    if (this.hoverTimeoutId !== null) {
      window.clearTimeout(this.hoverTimeoutId);
      this.hoverTimeoutId = null;
    }
  }
}
