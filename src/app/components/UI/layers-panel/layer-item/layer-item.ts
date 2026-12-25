import { Component, computed, inject, input, output, signal } from '@angular/core';
import {
  PointerGesture,
  type GestureTapEvent,
} from '../../../../directives/pointer-gesture';
import { ScrubbableField } from '../../../../directives/scrubbable-field';
import { GraphemeSpecsService } from '../../../../services/grapheme-specs/grapheme-specs';
import { type Grapheme, type GraphemeId } from '../../../../services/grapheme-specs/grapheme.interface';
import { SelectionService } from '../../../../services/selection/selection';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';

export interface LayerAddAttachEvent {
  readonly graphemeId: GraphemeId,
  readonly leftPx: number,
  readonly topPx: number,
}

/**
 * Single layer row inside `LayersPanel`, keyed strictly by `GraphemeId`.
 * Provides scrubbable numeric fields with unique DOM IDs and semantic action buttons.
 */
@Component({
  selector: 'app-layer-item',
  imports: [InlineSvg, PointerGesture, ScrubbableField],
  templateUrl: './layer-item.html',
  styleUrl: './layer-item.scss',
})
export class LayerItem {
  private static readonly BUTTON_DOUBLE_TAP_GUARD_MS = 500;

  private readonly specsService = inject(GraphemeSpecsService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly transformService = inject(TransformService);

  /** Immutable domain grapheme represented by this row. */
  public readonly grapheme = input.required<Grapheme>();

  /** Emitted when the user requests opening the attachment picker for a `head` layer. */
  public readonly addAttachRequested = output<LayerAddAttachEvent>();

  protected readonly draggingField = signal<boolean>(false);

  protected readonly iconSrc = computed<string>(() => this.specsService.getIconSrc(this.grapheme()));
  protected readonly displayName = computed<string>(() => this.specsService.getDisplayName(this.grapheme()));
  protected readonly isRotatable = computed<boolean>(() => this.specsService.isRotatable(this.grapheme()));
  protected readonly isFlippable = computed<boolean>(() => this.specsService.isFlippable(this.grapheme()));
  protected readonly isFlipped = computed<boolean>(() => this.specsService.isFlipped(this.grapheme()));
  protected readonly rotation = computed<number>(() => this.specsService.getRotation(this.grapheme()));

  protected readonly isLocationPrimary = computed<boolean>(() => {
    const grapheme = this.grapheme();
    return grapheme.type === 'location' && this.specsService.isLocationPrimaryOrientation(grapheme.specId);
  });

  protected readonly isMainSelection = computed<boolean>(() => (
    this.selectionService.mainSelectedId() === this.grapheme().id
  ));

  protected readonly isSecondarySelection = computed<boolean>(() => (
    !this.isMainSelection() && this.selectionService.selectedIdSet().has(this.grapheme().id)
  ));

  protected readonly xInputId = computed<string>(() => `layer-x-${this.grapheme().id}`);
  protected readonly yInputId = computed<string>(() => `layer-y-${this.grapheme().id}`);
  protected readonly rotInputId = computed<string>(() => `layer-rot-${this.grapheme().id}`);

  private lastButtonPressTime = 0;
  private scrubStartX = 0;
  private scrubStartY = 0;
  private scrubStartRotation = 0;
  private fieldEditStartX = 0;
  private fieldEditStartY = 0;
  private fieldEditStartRot = 0;
  private editingField: 'x' | 'y' | 'rot' | null = null;

  protected onCardTap(event: GestureTapEvent): void {
    if (this.transformService.isKeyboardModal()) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, label, form')) {
      return;
    }

    const id = this.grapheme().id;
    if (event.ctrlKey || event.metaKey) {
      this.selectionService.toggleMultiSelect(id);
    } else {
      this.selectionService.selectOnly(id);
    }
  }

  protected onCardHold(): void {
    this.selectionService.toggleMultiSelect(this.grapheme().id);
  }

  protected onCardDoubleTap(): void {
    if (Date.now() - this.lastButtonPressTime > LayerItem.BUTTON_DOUBLE_TAP_GUARD_MS) {
      this.viewportService.lookAtGrapheme(this.grapheme().id);
    }
  }

  protected onScrubStart(): void {
    const grapheme = this.grapheme();
    this.draggingField.set(true);
    this.scrubStartX = grapheme.x;
    this.scrubStartY = grapheme.y;
    this.scrubStartRotation = this.rotation();
    this.selectionService.selectOnly(grapheme.id);
  }

  protected onScrubDelta(field: 'x' | 'y' | 'rot', totalDeltaPx: number): void {
    const grapheme = this.grapheme();
    if (grapheme.locked) {
      return;
    }

    if (field === 'x') {
      const nextX = Math.round(this.scrubStartX + totalDeltaPx / this.viewportService.scale());
      this.transformService.commitFieldMove(
        grapheme.id,
        this.scrubStartX,
        this.scrubStartY,
        nextX,
        this.scrubStartY,
        true,
      );
    } else if (field === 'y') {
      const nextY = Math.round(this.scrubStartY + totalDeltaPx / this.viewportService.scale());
      this.transformService.commitFieldMove(
        grapheme.id,
        this.scrubStartX,
        this.scrubStartY,
        this.scrubStartX,
        nextY,
        true,
      );
    } else {
      const nextRot = this.scrubStartRotation + totalDeltaPx / 5;
      this.transformService.commitFieldRotation(grapheme.id, this.scrubStartRotation, nextRot, true, true);
    }
  }

  protected onScrubEnd(): void {
    this.draggingField.set(false);
  }

  protected onFieldFocus(field: 'x' | 'y' | 'rot'): void {
    const grapheme = this.grapheme();
    this.editingField = field;
    this.fieldEditStartX = grapheme.x;
    this.fieldEditStartY = grapheme.y;
    this.fieldEditStartRot = this.rotation();
  }

  protected onFieldInput(event: Event, field: 'x' | 'y' | 'rot'): void {
    const input = event.target as HTMLInputElement | null;
    const grapheme = this.grapheme();
    if (!input || grapheme.locked) {
      return;
    }

    const numeric = Number(input.value);
    if (Number.isNaN(numeric)) {
      return;
    }

    if (this.editingField !== field) {
      this.onFieldFocus(field);
    }

    if (field === 'x') {
      this.transformService.commitFieldMove(
        grapheme.id,
        this.fieldEditStartX,
        this.fieldEditStartY,
        Math.round(numeric),
        grapheme.y,
        true,
      );
    } else if (field === 'y') {
      this.transformService.commitFieldMove(
        grapheme.id,
        this.fieldEditStartX,
        this.fieldEditStartY,
        grapheme.x,
        Math.round(numeric),
        true,
      );
    } else {
      this.transformService.commitFieldRotation(grapheme.id, this.fieldEditStartRot, numeric, false, true);
    }
  }

  protected onFieldChange(event: Event, field: 'x' | 'y' | 'rot'): void {
    const input = event.target as HTMLInputElement | null;
    const grapheme = this.grapheme();
    if (!input || grapheme.locked) {
      return;
    }

    const numeric = Number(input.value);
    if (!Number.isNaN(numeric)) {
      if (field === 'x') {
        this.transformService.commitFieldMove(
          grapheme.id,
          this.fieldEditStartX,
          this.fieldEditStartY,
          Math.round(numeric),
          grapheme.y,
          true,
        );
      } else if (field === 'y') {
        this.transformService.commitFieldMove(
          grapheme.id,
          this.fieldEditStartX,
          this.fieldEditStartY,
          grapheme.x,
          Math.round(numeric),
          true,
        );
      } else {
        this.transformService.commitFieldRotation(grapheme.id, this.fieldEditStartRot, numeric, true, true);
      }
    }

    this.editingField = null;
    input.blur();
  }

  protected onFlipClick(): void {
    this.lastButtonPressTime = Date.now();
    this.transformService.toggleFlip(this.grapheme().id);
  }

  protected onAddAttachClick(event: MouseEvent): void {
    this.lastButtonPressTime = Date.now();
    const button = event.currentTarget as HTMLElement | null;
    if (!button) {
      return;
    }

    const rect = button.getBoundingClientRect();
    this.selectionService.selectOnly(this.grapheme().id);
    this.addAttachRequested.emit({
      graphemeId: this.grapheme().id,
      leftPx: rect.left,
      topPx: rect.top,
    });
  }

  protected onLockClick(): void {
    this.lastButtonPressTime = Date.now();
    this.transformService.toggleLock(this.grapheme().id);
  }

  protected onDuplicateClick(): void {
    this.lastButtonPressTime = Date.now();
    this.transformService.duplicateOne(this.grapheme().id);
  }

  protected onDeleteClick(): void {
    this.lastButtonPressTime = Date.now();
    this.transformService.deleteOne(this.grapheme().id);
  }
}
