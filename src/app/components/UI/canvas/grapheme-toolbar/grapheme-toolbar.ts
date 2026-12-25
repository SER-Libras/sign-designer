import { Component, computed, inject, output } from '@angular/core';
import {
  PointerGesture,
  type GestureDragMoveEvent,
  type GestureDragStartEvent,
  type GestureTapEvent,
} from '../../../../directives/pointer-gesture';
import { GraphemeSpecsService } from '../../../../services/grapheme-specs/grapheme-specs';
import { SelectionService } from '../../../../services/selection/selection';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';

export interface AddAttachTriggerEvent {
  readonly rightPx: number,
  readonly topPx: number,
}

/**
 * Floating contextual pill toolbar anchored above the primary selected grapheme
 * (or selected head attachment). Uses semantic `<button>` controls.
 */
@Component({
  selector: 'app-grapheme-toolbar',
  imports: [InlineSvg, PointerGesture],
  templateUrl: './grapheme-toolbar.html',
  styleUrl: './grapheme-toolbar.scss',
})
export class GraphemeToolbar {
  private readonly specsService = inject(GraphemeSpecsService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly transformService = inject(TransformService);

  /** Emitted when the user clicks the add-attachment button on a selected `head` grapheme. */
  public readonly addAttachRequested = output<AddAttachTriggerEvent>();

  protected readonly mainGrapheme = this.selectionService.mainSelectedGrapheme;
  protected readonly selectedAttachmentId = this.selectionService.selectedAttachmentId;

  protected readonly visible = computed<boolean>(() => (
    this.mainGrapheme() !== null && !this.transformService.isKeyboardModal()
  ));

  protected readonly isRotatable = computed<boolean>(() => {
    const grapheme = this.mainGrapheme();
    return grapheme ? this.specsService.isRotatable(grapheme) : false;
  });

  protected readonly isFlippable = computed<boolean>(() => {
    const grapheme = this.mainGrapheme();
    return grapheme ? this.specsService.isFlippable(grapheme) : false;
  });

  protected readonly isFlipped = computed<boolean>(() => {
    const grapheme = this.mainGrapheme();
    return grapheme ? this.specsService.isFlipped(grapheme) : false;
  });

  protected readonly isFlipIconFlipped = computed<boolean>(() => {
    const grapheme = this.mainGrapheme();
    if (!grapheme) {
      return false;
    }

    if (grapheme.type === 'location') {
      return !this.specsService.isLocationPrimaryOrientation(grapheme.specId);
    }

    return this.specsService.isFlipped(grapheme);
  });

  protected readonly toolbarStyle = computed(() => {
    const grapheme = this.mainGrapheme();
    if (!grapheme) {
      return null;
    }

    const scale = this.viewportService.scale();
    const attachmentId = this.selectedAttachmentId();

    if (!grapheme.locked && attachmentId !== null && grapheme.type === 'head') {
      const attachFootprint = this.specsService.getAttachmentMaxFootprint(attachmentId);
      const centerX = grapheme.x + (attachFootprint.left + attachFootprint.right) / 2;
      const topY = grapheme.y + attachFootprint.top;
      const anchor = this.viewportService.graphemeToCanvas({ x: centerX, y: topY });
      return {
        top: `calc(${anchor.y}px - 3rem)`,
        left: `calc(${anchor.x}px - 1rem)`,
        width: '2rem',
      };
    }

    const itemCount = this.computeItemCount();
    const widthRem = 2 * itemCount + 0.5 * (itemCount - 1);
    const footprint = this.specsService.getEffectiveMaxFootprint(grapheme);
    const flipped = this.specsService.isFlipped(grapheme);
    const rotatable = this.specsService.isRotatable(grapheme);
    const rotation = rotatable ? this.specsService.getRotation(grapheme) : 0;

    const minX = (flipped ? -footprint.right : footprint.left) * scale;
    const minY = footprint.top * scale;
    const maxX = (flipped ? -footprint.left : footprint.right) * scale;
    const maxY = footprint.bottom * scale;
    const anchorOffset = this.specsService.calculateToolbarAnchor(minX, minY, maxX, maxY, rotation);
    const canvasPoint = this.viewportService.graphemeToCanvas({ x: grapheme.x, y: grapheme.y });

    return {
      top: `calc(${anchorOffset.y + canvasPoint.y}px - 3rem)`,
      left: `calc(${anchorOffset.x + canvasPoint.x}px - ${widthRem / 2}rem)`,
      width: `${widthRem}rem`,
    };
  });

  protected onRotateDragStart(event: GestureDragStartEvent): void {
    this.transformService.startPointerRotate(event.clientX, event.clientY, event.pointerType);
  }

  protected onRotateDragMove(event: GestureDragMoveEvent): void {
    this.transformService.updatePointerRotate(event.clientX, event.clientY, {
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
    });
  }

  protected onRotateDragEnd(): void {
    this.transformService.endPointerRotate();
  }

  protected onRotateTap(event: GestureTapEvent): void {
    this.transformService.stepRotateSelected(event.shiftKey ? 45 : 5);
  }

  protected onRotateHold(): void {
    this.transformService.stepRotateSelected(45);
  }

  protected onFlipClick(): void {
    this.transformService.flipSelected();
  }

  protected onLockClick(): void {
    this.transformService.toggleLockSelected();
  }

  protected onDuplicateClick(): void {
    this.transformService.duplicateSelected();
  }

  protected onDeleteClick(): void {
    this.transformService.deleteSelected();
  }

  protected onAddAttachClick(event: MouseEvent): void {
    const button = event.currentTarget as HTMLElement | null;
    if (!button) {
      return;
    }

    const rect = button.getBoundingClientRect();
    this.addAttachRequested.emit({ rightPx: rect.right, topPx: rect.top });
  }

  protected onDeleteAttachClick(): void {
    this.transformService.removeSelectedAttachment();
  }

  private computeItemCount(): number {
    const grapheme = this.mainGrapheme();
    if (!grapheme || grapheme.locked) {
      return 1;
    }

    if (grapheme.type === 'head') {
      return 4;
    }

    return 3 + Number(this.isRotatable()) + Number(this.isFlippable());
  }
}
