import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  PointerGesture,
  type GestureDragMoveEvent,
  type GesturePinchMoveEvent,
} from '../../../directives/pointer-gesture';
import { SelectionService } from '../../../services/selection/selection';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { TransformService } from '../../../services/transform/transform';
import { ViewportService } from '../../../services/viewport/viewport';
import { CanvasGrapheme } from './canvas-grapheme/canvas-grapheme';
import { GraphemeToolbar, type AddAttachTriggerEvent } from './grapheme-toolbar/grapheme-toolbar';
import { RotationGizmo } from './rotation-gizmo/rotation-gizmo';
import { SelectionOverlay } from './selection-overlay/selection-overlay';

/**
 * Interactive sign notation canvas hosting grapheme layers in strict painter's-algorithm DOM order,
 * camera pan/zoom interactions, selection overlays, floating toolbar, and transform gizmos.
 */
@Component({
  selector: 'app-canvas',
  imports: [
    CanvasGrapheme,
    SelectionOverlay,
    GraphemeToolbar,
    RotationGizmo,
    PointerGesture,
  ],
  templateUrl: './canvas.html',
  styleUrl: './canvas.scss',
})
export class Canvas {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly signDocumentService = inject(SignDocumentService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly transformService = inject(TransformService);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLDivElement>>('canvasElement');

  /** Disables wheel zoom/pan when an add menu overlay is open. */
  public readonly menuOpen = input<boolean>(false);

  /** Emitted when the toolbar's add-attachment button is clicked. */
  public readonly addAttachRequested = output<AddAttachTriggerEvent>();

  private isMiddleMousePanning = false;
  private lastMiddleX = 0;
  private lastMiddleY = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      const canvas = this.canvasRef().nativeElement;
      this.syncCanvasRect();

      if (typeof ResizeObserver === 'function') {
        this.resizeObserver = new ResizeObserver(() => this.syncCanvasRect());
        this.resizeObserver.observe(canvas);
      }

      const wheelListener = (event: WheelEvent): void => this.onWheel(event);
      canvas.addEventListener('wheel', wheelListener, { passive: false });

      const mouseMoveListener = (event: MouseEvent): void => {
        if (!this.isMiddleMousePanning) {
          return;
        }

        const scale = this.viewportService.scale();
        this.viewportService.panBy(
          (event.clientX - this.lastMiddleX) / scale,
          (event.clientY - this.lastMiddleY) / scale,
        );
        this.lastMiddleX = event.clientX;
        this.lastMiddleY = event.clientY;
      };

      const mouseUpListener = (event: MouseEvent): void => {
        if (event.button === 1) {
          this.isMiddleMousePanning = false;
        }
      };

      document.addEventListener('mousemove', mouseMoveListener);
      document.addEventListener('mouseup', mouseUpListener);

      this.destroyRef.onDestroy(() => {
        this.resizeObserver?.disconnect();
        canvas.removeEventListener('wheel', wheelListener);
        document.removeEventListener('mousemove', mouseMoveListener);
        document.removeEventListener('mouseup', mouseUpListener);
      });
    });
  }

  /**
   * Moves keyboard focus onto the canvas surface.
   */
  public focus(): void {
    this.canvasRef().nativeElement.focus();
  }

  protected onMouseDown(event: MouseEvent): void {
    if (event.button === 1) {
      this.isMiddleMousePanning = true;
      this.lastMiddleX = event.clientX;
      this.lastMiddleY = event.clientY;
      event.preventDefault();
    }
  }

  protected onBackgroundDragMove(event: GestureDragMoveEvent): void {
    if (this.transformService.mode() !== 'idle') {
      return;
    }

    const scale = this.viewportService.scale();
    this.viewportService.panBy(event.dx / scale, event.dy / scale);
  }

  protected onBackgroundTap(): void {
    if (this.transformService.isKeyboardModal()) {
      return;
    }

    this.selectionService.deselectAll();
  }

  protected onPinchMove(event: GesturePinchMoveEvent): void {
    if (this.transformService.mode() !== 'idle') {
      return;
    }

    const scale = this.viewportService.scale();
    this.viewportService.panBy(event.dx / scale, event.dy / scale);
    this.viewportService.zoomAtClientPoint(event.scaleFactor, event.centerX, event.centerY);
  }

  protected onAddAttachRequested(event: AddAttachTriggerEvent): void {
    this.addAttachRequested.emit(event);
  }

  private onWheel(event: WheelEvent): void {
    if (this.menuOpen()) {
      return;
    }

    const scale = this.viewportService.scale();
    if (event.ctrlKey || event.metaKey) {
      this.viewportService.zoomAtClientPoint(event.deltaY > 0 ? 0.95 : 1.05, event.clientX, event.clientY);
    } else if (event.shiftKey) {
      this.viewportService.panBy(-event.deltaY / scale, 0);
    } else {
      this.viewportService.panBy(-event.deltaX / scale, -event.deltaY / scale);
    }

    event.preventDefault();
  }

  private syncCanvasRect(): void {
    this.viewportService.updateCanvasRect(this.canvasRef().nativeElement.getBoundingClientRect());
  }
}
