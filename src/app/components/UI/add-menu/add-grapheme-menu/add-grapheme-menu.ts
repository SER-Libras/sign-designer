import { Component, computed, inject, input, output } from '@angular/core';
import { GraphemeSpecsService } from '../../../../services/grapheme-specs/grapheme-specs';
import { type AddMenuCategory, type CatalogItem } from '../../../../services/grapheme-specs/grapheme.interface';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';

export interface GraphemeAddSelection {
  readonly category: AddMenuCategory,
  readonly id: number,
}

/**
 * Scrollable grid menu listing grapheme or attachment items for a given category.
 */
@Component({
  selector: 'app-add-grapheme-menu',
  imports: [InlineSvg],
  templateUrl: './add-grapheme-menu.html',
  styleUrl: './add-grapheme-menu.scss',
})
export class AddGraphemeMenu {
  private readonly specsService = inject(GraphemeSpecsService);

  /** Catalog category to display (all categories except `'plane'`, which adds directly). */
  public readonly category = input.required<Exclude<AddMenuCategory, 'plane'>>();

  /** CSS width of the menu container. */
  public readonly width = input<string>('250px');

  /** CSS height of the menu container. */
  public readonly height = input<string>('750px');

  /** Emitted when the user picks a grapheme or attachment item. */
  public readonly itemSelected = output<GraphemeAddSelection>();

  protected readonly items = computed<readonly CatalogItem[]>(() => (
    this.specsService.getCatalogItems(this.category())
  ));

  protected readonly menuHeight = computed<string>(() => this.height());

  protected getItemAriaLabel(item: CatalogItem): string {
    switch (this.category()) {
      case 'handconf':
        return `Adicionar configuração de mão ${item.id}`;
      case 'movement':
        return `Adicionar movimento ${item.id}`;
      case 'attach':
        return `Adicionar anexo ${item.id}`;
      case 'location':
        return `Adicionar locação ${item.id + 1}`;
      case 'faceexp':
        return `Adicionar expressão facial ${item.id + 1}`;
    }
  }

  protected onSelectItem(item: CatalogItem): void {
    this.itemSelected.emit({
      category: this.category(),
      id: item.id,
    });
  }
}
