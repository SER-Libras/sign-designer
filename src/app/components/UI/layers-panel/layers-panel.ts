import { Component, ElementRef, inject, output, viewChild } from '@angular/core';
import { ListNavigation } from '../../../directives/list-navigation';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { InlineSvg } from '../../common/inline-svg/inline-svg';
import { LayerItem, type LayerAddAttachEvent } from './layer-item/layer-item';

/**
 * Right/bottom drawer panel containing the add/export action bar and the ordered grapheme layers list.
 */
@Component({
  selector: 'app-layers-panel',
  imports: [InlineSvg, LayerItem, ListNavigation],
  templateUrl: './layers-panel.html',
  styleUrl: './layers-panel.scss',
})
export class LayersPanel {
  protected readonly signDocumentService = inject(SignDocumentService);

  private readonly addButtonRef = viewChild.required<ElementRef<HTMLButtonElement>>('addButton');

  /** Emitted when the user clicks the top `Adicionar` button. */
  public readonly addGraphemeRequested = output<DOMRect>();

  /** Emitted when the user clicks the top `Exportar` button. */
  public readonly exportRequested = output<void>();

  /** Emitted when a `head` layer requests opening the attachment picker menu. */
  public readonly addAttachRequested = output<LayerAddAttachEvent>();

  /**
   * Returns whether the given DOM node belongs to the top `Adicionar` button.
   *
   * @param node Event target node to test.
   * @returns `true` if `node` is inside the add button.
   */
  public containsAddButton(node: Node | null): boolean {
    return node !== null && this.addButtonRef().nativeElement.contains(node);
  }

  protected onAddClick(): void {
    this.addGraphemeRequested.emit(this.addButtonRef().nativeElement.getBoundingClientRect());
  }

  protected onExportClick(): void {
    this.exportRequested.emit();
  }

  protected onLayerAddAttach(event: LayerAddAttachEvent): void {
    this.addAttachRequested.emit(event);
  }
}
