import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  isDevMode,
  signal,
  viewChild,
} from '@angular/core';
import { ExportService } from '../../../services/export/export';
import { SelectionService } from '../../../services/selection/selection';
import { ShortcutsService, type ShortcutAction } from '../../../services/shortcuts/shortcuts';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { TransformService } from '../../../services/transform/transform';
import { UndoRedoService } from '../../../services/undo/undo-redo';
import { ViewportService } from '../../../services/viewport/viewport';
import { ResizablePanel } from '../../layout/resizable-panel/resizable-panel';
import { AddGraphemeMenu, type GraphemeAddSelection } from '../add-menu/add-grapheme-menu/add-grapheme-menu';
import { AddTypeMenu } from '../add-menu/add-type-menu/add-type-menu';
import { Canvas } from '../canvas/canvas';
import { type AddAttachTriggerEvent } from '../canvas/grapheme-toolbar/grapheme-toolbar';
import { LayersPanel } from '../layers-panel/layers-panel';
import { type LayerAddAttachEvent } from '../layers-panel/layer-item/layer-item';

type ActiveMenu = 'none' | 'grapheme' | 'attach';

/**
 * Main sign designer workspace coordinating the canvas, layers panel, add menus,
 * keyboard shortcuts, screen-reader announcements, and unsaved-changes guard.
 */
@Component({
  selector: 'app-designer',
  imports: [
    ResizablePanel,
    Canvas,
    LayersPanel,
    AddTypeMenu,
    AddGraphemeMenu,
  ],
  templateUrl: './designer.html',
  styleUrl: './designer.scss',
  host: {
    '(contextmenu)': 'onContextMenu($event)',
  },
})
export class Designer {
  private static readonly ADD_MENU_WIDTH_PX = 300;
  private static readonly ADD_ATTACH_MIN_HEIGHT_PX = 300;
  private static readonly ADD_ATTACH_MAX_HEIGHT_PX = 750;

  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly signDocumentService = inject(SignDocumentService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly transformService = inject(TransformService);
  private readonly undoRedoService = inject(UndoRedoService);
  private readonly shortcutsService = inject(ShortcutsService);
  private readonly exportService = inject(ExportService);

  private readonly canvasRef = viewChild<Canvas>('canvas');
  private readonly layersPanelRef = viewChild<LayersPanel>('layersPanel');
  private readonly addTypeMenuRef = viewChild<ElementRef<HTMLElement>>('addTypeMenu');
  private readonly addAttachMenuRef = viewChild<ElementRef<HTMLElement>>('addAttachMenu');

  protected readonly activeMenu = signal<ActiveMenu>('none');
  protected readonly menuOpen = computed<boolean>(() => this.activeMenu() !== 'none');
  protected readonly addMenuWidthPx = Designer.ADD_MENU_WIDTH_PX;
  protected readonly addMenuTop = signal<string>('auto');
  protected readonly addMenuLeft = signal<string>('auto');
  protected readonly addMenuRight = signal<string>('auto');
  protected readonly addAttachMenuHeightPx = signal<number>(Designer.ADD_ATTACH_MAX_HEIGHT_PX);
  protected readonly announcement = signal<string>('');

  private addMenuOrigin: 'button' | 'keyboard' = 'button';
  private addMenuCursorClient = { x: 0, y: 0 };
  private initialGraphemeInitialized = false;

  constructor() {
    // Defer creating and focusing the default grapheme until the canvas has a measured rect
    // so SSR and first paint never flash an out-of-place ghost outline or toolbar.
    effect(() => {
      const rect = this.viewportService.canvasRect();
      if (this.initialGraphemeInitialized || !isPlatformBrowser(this.platformId) || !rect) {
        return;
      }

      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      this.initialGraphemeInitialized = true;

      if (this.signDocumentService.graphemes().length === 0) {
        const initial = this.signDocumentService.createHandconf(13, 0, 0);
        this.signDocumentService.appendGraphemes([initial]);
        this.selectionService.selectOnly(initial.id);
      }

      const mainId = this.selectionService.mainSelectedId();
      if (mainId !== null) {
        this.viewportService.lookAtGrapheme(mainId, false);
      }
    });

    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      this.registerShortcuts();
      this.attachDocumentListeners();
    });
  }

  protected onContextMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }

  protected onAddGraphemeRequested(buttonRect: DOMRect): void {
    if (this.activeMenu() === 'grapheme' && this.addMenuOrigin === 'button') {
      this.closeMenus();
      return;
    }

    this.addMenuOrigin = 'button';
    this.positionMenuHorizontally(buttonRect.left);
    this.addMenuTop.set(`calc(${buttonRect.bottom}px + 0.25rem)`);
    this.activeMenu.set('grapheme');
  }

  protected onToolbarAddAttachRequested(event: AddAttachTriggerEvent): void {
    if (this.activeMenu() === 'attach') {
      this.closeMenus();
      return;
    }

    this.openAddAttachMenu(event.rightPx, event.topPx);
  }

  protected onLayerAddAttachRequested(event: LayerAddAttachEvent): void {
    this.openAddAttachMenu(event.leftPx, event.topPx);
  }

  protected onMenuAddSelected(selection: GraphemeAddSelection): void {
    const worldPos = this.addMenuOrigin === 'keyboard'
      ? this.viewportService.clientToGrapheme(this.addMenuCursorClient)
      : this.viewportService.center();

    this.transformService.addGraphemeFromMenu(selection.category, selection.id, worldPos);
    this.closeMenus();
  }

  protected onExportRequested(): void {
    void this.exportService.export();
  }

  private openAddAttachMenu(clientX: number, clientY: number): void {
    this.positionMenuHorizontally(clientX);

    const minH = Designer.ADD_ATTACH_MIN_HEIGHT_PX;
    const maxH = Designer.ADD_ATTACH_MAX_HEIGHT_PX;
    const viewH = window.innerHeight;

    let menuHeight: number;
    let topPx: number;

    if (clientY + minH > viewH) {
      menuHeight = viewH >= maxH ? maxH : viewH;
      topPx = viewH - menuHeight;
    } else if (clientY + maxH <= viewH) {
      menuHeight = maxH;
      topPx = clientY;
    } else {
      menuHeight = viewH - clientY;
      topPx = clientY;
    }

    this.addAttachMenuHeightPx.set(menuHeight);
    this.addMenuTop.set(`${topPx}px`);
    this.activeMenu.set('attach');
  }

  private positionMenuHorizontally(clientX: number): void {
    if (clientX + this.addMenuWidthPx > window.innerWidth) {
      this.addMenuLeft.set('auto');
      this.addMenuRight.set('0px');
    } else {
      this.addMenuLeft.set(`${clientX}px`);
      this.addMenuRight.set('auto');
    }
  }

  private closeMenus(): void {
    this.activeMenu.set('none');
  }

  private isPointerOverMainSelection(clientX: number, clientY: number): boolean {
    const main = this.selectionService.mainSelectedGrapheme();
    if (!main) {
      return false;
    }

    const box = document.querySelector(`[data-selection-id="${main.id}"]`) as HTMLElement | null;
    if (!box) {
      return false;
    }

    const rect = box.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  private registerShortcuts(): void {
    const registrations: readonly (readonly [ShortcutAction, (event: KeyboardEvent) => void])[] = [
      ['move', () => this.transformService.startKeyboardMove()],
      ['constrainX', () => this.transformService.toggleAxisConstraint('x')],
      ['constrainY', () => this.transformService.toggleAxisConstraint('y')],
      ['rotate', () => this.transformService.startKeyboardRotate()],
      ['flip', () => this.transformService.flipSelected()],
      ['lock', () => this.transformService.toggleLockSelected()],
      ['selectAll', () => this.selectionService.selectAll()],
      ['deselectAll', () => this.selectionService.deselectAll()],
      ['invertSelection', () => this.selectionService.invertSelection()],
      ['delete', () => {
        this.transformService.deleteSelected();
        this.canvasRef()?.focus();
      }],
      ['duplicate', (event) => {
        this.transformService.duplicateSelected();
        event.preventDefault();
      }],
      ['lookAtGrapheme', () => {
        const mainId = this.selectionService.mainSelectedId();
        if (mainId !== null) {
          this.viewportService.lookAtGrapheme(mainId);
        }
      }],
      ['apply', () => {
        if (this.transformService.isKeyboardModal()) {
          this.transformService.applyKeyboardTransform();
        }
      }],
      ['cancel', () => {
        if (this.transformService.isKeyboardModal()) {
          this.transformService.cancelKeyboardTransform();
        }

        if (this.menuOpen()) {
          this.closeMenus();
        }
      }],
      ['zoomIn', (event) => {
        this.viewportService.zoomAtClientPoint(1.25);
        event.preventDefault();
      }],
      ['zoomOut', (event) => {
        this.viewportService.zoomAtClientPoint(0.75);
        event.preventDefault();
      }],
      ['undo', (event) => {
        event.preventDefault();
        const desc = this.undoRedoService.lastUndoDescription();
        void this.undoRedoService.undo().then(() => {
          if (desc) {
            this.announcement.set(`Desfeito: ${desc}`);
          }
        });
      }],
      ['redo', (event) => {
        event.preventDefault();
        const desc = this.undoRedoService.lastRedoDescription();
        void this.undoRedoService.redo().then(() => {
          if (desc) {
            this.announcement.set(`Refeito: ${desc}`);
          }
        });
      }],
      ['add', (event) => {
        event.preventDefault();
        const cursor = this.transformService.pointerClientPos();
        const main = this.selectionService.mainSelectedGrapheme();
        if (
          main &&
          main.type === 'head' &&
          !main.locked &&
          this.isPointerOverMainSelection(cursor.x, cursor.y)
        ) {
          this.openAddAttachMenu(cursor.x, cursor.y);
        } else {
          this.addMenuOrigin = 'keyboard';
          this.addMenuCursorClient = cursor;
          this.positionMenuHorizontally(cursor.x);
          this.addMenuTop.set(`${cursor.y}px`);
          this.activeMenu.set('grapheme');
        }
      }],
      ['export', (event) => {
        event.preventDefault();
        void this.exportService.export();
      }],
    ];

    for (const [action, callback] of registrations) {
      this.shortcutsService.register(action, callback);
    }

    this.destroyRef.onDestroy(() => {
      for (const [action, callback] of registrations) {
        this.shortcutsService.unregister(action, callback);
      }
    });
  }

  private attachDocumentListeners(): void {
    const onMouseMove = (event: MouseEvent): void => {
      this.transformService.handlePointerMove(event.clientX, event.clientY, {
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      });
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (this.activeMenu() === 'grapheme') {
        const overMenu = this.addTypeMenuRef()?.nativeElement.contains(target) ?? false;
        const overButton = this.layersPanelRef()?.containsAddButton(target) ?? false;
        if (!overMenu && !overButton) {
          this.closeMenus();
        }
      } else if (this.activeMenu() === 'attach') {
        const overMenu = this.addAttachMenuRef()?.nativeElement.contains(target) ?? false;
        const overButton = target?.closest('.add-attach-button') !== null;
        if (!overMenu && !overButton) {
          this.closeMenus();
        }
      }
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (!this.transformService.isKeyboardModal()) {
        return;
      }

      if (event.button === 2) {
        this.transformService.cancelKeyboardTransform();
        event.preventDefault();
        event.stopPropagation();
      } else if (event.button === 0) {
        this.transformService.applyKeyboardTransform();
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onModifierKey = (event: KeyboardEvent): void => {
      if (
        !event.repeat &&
        this.transformService.isRotating() &&
        (event.key === 'Control' || event.key === 'Meta' || event.key === 'Shift' || event.key === 'Alt')
      ) {
        this.transformService.refreshRotationSnap({
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
        });
      }
    };

    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (this.undoRedoService.isDirty()) {
        event.preventDefault();
      }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('keydown', onModifierKey);
    document.addEventListener('keyup', onModifierKey);
    if (!isDevMode()) {
      window.addEventListener('beforeunload', onBeforeUnload);
    }

    this.destroyRef.onDestroy(() => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('keydown', onModifierKey);
      document.removeEventListener('keyup', onModifierKey);
      if (!isDevMode()) {
        window.removeEventListener('beforeunload', onBeforeUnload);
      }
    });
  }
}
