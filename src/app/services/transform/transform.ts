import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, Service, computed, effect, inject, signal } from '@angular/core';
import { GraphemeSpecsService } from '../grapheme-specs/grapheme-specs';
import {
  type AddMenuCategory,
  type Grapheme,
  type GraphemeId,
  type Point2D,
  type ZOrderStepDirection,
} from '../grapheme-specs/grapheme.interface';
import { SelectionService } from '../selection/selection';
import { SignDocumentService } from '../sign-document/sign-document';
import {
  AddGraphemesCommand,
  FlipGraphemesCommand,
  ModifyHeadAttachmentCommand,
  MoveGraphemesCommand,
  RemoveGraphemesCommand,
  ReorderGraphemesCommand,
  RotateGraphemesCommand,
  SetGraphemesLockCommand,
  type FlipCommandEntry,
  type LockCommandEntry,
  type MoveCommandEntry,
  type RotateCommandEntry,
} from '../undo/commands/grapheme-commands';
import { UndoRedoService } from '../undo/undo-redo';
import { ViewportService } from '../viewport/viewport';

export type TransformMode = 'idle' | 'pointer-move' | 'pointer-rotate' | 'keyboard-move' | 'keyboard-rotate';
export type AxisConstraint = 'none' | 'x' | 'y';

export interface RotationModifiers {
  readonly ctrlKey: boolean,
  readonly metaKey: boolean,
  readonly shiftKey: boolean,
  readonly altKey: boolean,
}

export interface AxisGuideLine {
  readonly key: string,
  readonly axis: 'x' | 'y',
  readonly positionPx: number,
  readonly primary: boolean,
}

export interface RotationGizmoState {
  readonly lineHeightPx: number,
  readonly lineTransform: string,
  readonly lineTopPx: number,
  readonly lineLeftPx: number,
  readonly cursorTransform: string,
  readonly cursorTopPx: number,
  readonly cursorLeftPx: number,
}

/**
 * Coordinates interactive and modal grapheme transformations (pointer drag, rotation handle,
 * Blender-style `G`/`M` + `X`/`Y` move and `R` rotate), high-level undoable document actions,
 * and internal z-order reordering actions.
 */
@Service()
export class TransformService {
  private static readonly ROTATION_CURSOR_SIZE_PX = 49;
  private static readonly DUPLICATE_OFFSET = 50;

  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documentService = inject(SignDocumentService);
  private readonly specsService = inject(GraphemeSpecsService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly undoRedoService = inject(UndoRedoService);

  /** Active transformation mode. */
  public readonly mode = signal<TransformMode>('idle');

  /** Active axis constraint during keyboard modal movement. */
  public readonly axisConstraint = signal<AxisConstraint>('none');

  /** Latest tracked browser viewport pointer position. */
  public readonly pointerClientPos = signal<Point2D>({ x: 0, y: 0 });

  /** Whether custom rotation cursor replacement is enabled (configurable by future settings). */
  public readonly allowCursorReplacement = signal<boolean>(true);

  /** Whether a rotation gesture or modal keyboard rotation is currently active. */
  public readonly isRotating = computed<boolean>(() => {
    const mode = this.mode();
    return mode === 'pointer-rotate' || mode === 'keyboard-rotate';
  });

  /** Whether a modal keyboard transform (`G`/`M` or `R`) is currently active. */
  public readonly isKeyboardModal = computed<boolean>(() => {
    const mode = this.mode();
    return mode === 'keyboard-move' || mode === 'keyboard-rotate';
  });

  /** Whether the custom SVG rotation cursor should currently be displayed. */
  public readonly showRotationCursor = computed<boolean>(() => {
    return this.isRotating() && this.rotationCursorVisible() && this.allowCursorReplacement();
  });

  private readonly rotationCursorVisible = signal<boolean>(false);
  private readonly moveStartEntries = signal<readonly MoveCommandEntry[]>([]);
  private activeRotateEntries: RotateCommandEntry[] = [];
  private moveResidue: Point2D = { x: 0, y: 0 };
  private keyboardMoveStartClient: Point2D = { x: 0, y: 0 };
  private rotationCenterClient: Point2D = { x: 0, y: 0 };
  private initialCursorAngleDeg = 0;

  /** Screen-space X/Y axis guide lines displayed during constrained keyboard moves. */
  public readonly axisGuideLines = computed<readonly AxisGuideLine[]>(() => {
    if (this.mode() !== 'keyboard-move') {
      return [];
    }

    const constraint = this.axisConstraint();
    if (constraint === 'none') {
      return [];
    }

    const mainId = this.selectionService.mainSelectedId();
    const axis: 'x' | 'y' = constraint === 'x' ? 'x' : 'y';

    // Read viewport signals so guide lines stay pinned if viewport changes.
    this.viewportService.scale();
    this.viewportService.offsetX();
    this.viewportService.offsetY();
    this.viewportService.canvasRect();

    return this.moveStartEntries().map((entry) => {
      const canvasPoint = this.viewportService.graphemeToCanvas({ x: entry.fromX, y: entry.fromY });
      const positionPx = axis === 'x' ? canvasPoint.y - 1 : canvasPoint.x - 1;
      return {
        key: `${entry.id}-${axis}`,
        axis,
        positionPx,
        primary: entry.id === mainId,
      };
    });
  });

  /** Computed geometry for the rotation guide line and custom rotation cursor. */
  public readonly rotationGizmo = computed<RotationGizmoState | null>(() => {
    if (!this.isRotating()) {
      return null;
    }

    const mainGrapheme = this.selectionService.mainSelectedGrapheme();
    if (!mainGrapheme) {
      return null;
    }

    const pointer = this.pointerClientPos();
    const centerClient = this.viewportService.graphemeToClient({ x: mainGrapheme.x, y: mainGrapheme.y });
    const angle = (Math.atan2(centerClient.y - pointer.y, centerClient.x - pointer.x) * 180) / Math.PI - 90;
    const distance = Math.hypot(pointer.x - centerClient.x, pointer.y - centerClient.y);
    const lineHeightPx = Math.max(0, distance - 5);

    const radians = (angle * Math.PI) / 180;
    const offsetX = Math.cos(radians) * 2;
    const offsetY = Math.sin(radians) * 2;

    return {
      lineHeightPx,
      lineTransform: `rotate(${angle}deg)`,
      lineTopPx: pointer.y - offsetY,
      lineLeftPx: pointer.x - offsetX,
      cursorTransform: `rotate(${angle}deg)`,
      cursorTopPx: pointer.y - TransformService.ROTATION_CURSOR_SIZE_PX / 2,
      cursorLeftPx: pointer.x - TransformService.ROTATION_CURSOR_SIZE_PX / 2,
    };
  });

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      if (this.showRotationCursor()) {
        this.document.documentElement.style.cursor = 'none';
      } else {
        this.document.documentElement.style.removeProperty('cursor');
      }
    });

    this.destroyRef.onDestroy(() => {
      if (isPlatformBrowser(this.platformId)) {
        this.document.documentElement.style.removeProperty('cursor');
      }
    });
  }

  /**
   * Updates the tracked pointer position in client pixels and advances active keyboard modal transforms.
   *
   * @param clientX Browser viewport X coordinate.
   * @param clientY Browser viewport Y coordinate.
   * @param modifiers Active keyboard modifier flags for rotation snapping.
   */
  public handlePointerMove(clientX: number, clientY: number, modifiers: RotationModifiers): void {
    this.pointerClientPos.set({ x: clientX, y: clientY });

    const mode = this.mode();
    if (mode === 'keyboard-move') {
      this.applyKeyboardMoveFromClient(clientX, clientY);
    } else if (mode === 'keyboard-rotate') {
      this.applyRotationFromClient(clientX, clientY, modifiers);
    }
  }

  /**
   * Starts a pointer-driven drag move on the unlocked selected graphemes.
   *
   * @param targetId Grapheme ID that initiated the drag.
   * @param keepMultiSelection Whether modifier keys request preserving/adding multi-selection.
   * @returns `true` if a grapheme drag started, `false` if the target is locked (caller should pan canvas).
   */
  public startPointerMove(targetId: GraphemeId, keepMultiSelection: boolean): boolean {
    const target = this.documentService.getById(targetId);
    if (!target || target.locked) {
      return false;
    }

    if (this.selectionService.selectedIdSet().has(targetId) || keepMultiSelection) {
      this.selectionService.toggleMultiSelect(targetId, false);
    } else {
      this.selectionService.selectOnly(targetId);
    }

    const entries: MoveCommandEntry[] = [];
    for (const grapheme of this.selectionService.selectedGraphemes()) {
      if (!grapheme.locked) {
        entries.push({
          id: grapheme.id,
          fromX: grapheme.x,
          fromY: grapheme.y,
          toX: grapheme.x,
          toY: grapheme.y,
        });
      }
    }

    if (entries.length === 0) {
      return false;
    }

    this.moveResidue = { x: 0, y: 0 };
    this.moveStartEntries.set(entries);
    this.mode.set('pointer-move');
    return true;
  }

  /**
   * Applies an incremental pointer drag delta using sub-pixel residue accumulation.
   *
   * @param dxPx Incremental horizontal pointer delta in CSS pixels.
   * @param dyPx Incremental vertical pointer delta in CSS pixels.
   */
  public updatePointerMove(dxPx: number, dyPx: number): void {
    if (this.mode() !== 'pointer-move') {
      return;
    }

    const scale = this.viewportService.scale();
    const rawDx = dxPx / scale + this.moveResidue.x;
    const rawDy = dyPx / scale + this.moveResidue.y;
    const roundedDx = Math.round(rawDx);
    const roundedDy = Math.round(rawDy);

    this.moveResidue = {
      x: rawDx - roundedDx,
      y: rawDy - roundedDy,
    };

    if (roundedDx === 0 && roundedDy === 0) {
      return;
    }

    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    const entries = this.moveStartEntries();
    for (const entry of entries) {
      const current = this.documentService.getById(entry.id);
      if (current && !current.locked) {
        const nextX = current.x + roundedDx;
        const nextY = current.y + roundedDy;
        entry.toX = nextX;
        entry.toY = nextY;
        updates.set(entry.id, (grapheme) => ({ ...grapheme, x: nextX, y: nextY }));
      }
    }

    this.documentService.updateGraphemes(updates);
  }

  /**
   * Completes the active pointer drag move and pushes a `MoveGraphemesCommand` if positions changed.
   */
  public endPointerMove(): void {
    if (this.mode() !== 'pointer-move') {
      return;
    }

    const changed = this.moveStartEntries().filter(
      (entry) => entry.fromX !== entry.toX || entry.fromY !== entry.toY,
    );

    this.moveStartEntries.set([]);
    this.mode.set('idle');

    if (changed.length > 0) {
      this.undoRedoService.execute(new MoveGraphemesCommand('Mover grafemas', changed, this.documentService));
    }
  }

  /**
   * Starts a pointer-driven rotation gesture from the rotation handle.
   *
   * @param clientX Pointer X coordinate in client pixels.
   * @param clientY Pointer Y coordinate in client pixels.
   * @param pointerType Pointer type (`'mouse'`, `'touch'`, `'pen'`).
   * @returns `true` if rotation started, `false` otherwise.
   */
  public startPointerRotate(clientX: number, clientY: number, pointerType: string): boolean {
    const main = this.selectionService.mainSelectedGrapheme();
    if (!main) {
      return false;
    }

    const entries = this.collectRotatableEntries();
    if (entries.length === 0) {
      return false;
    }

    this.activeRotateEntries = entries;
    this.pointerClientPos.set({ x: clientX, y: clientY });
    this.rotationCenterClient = this.viewportService.graphemeToClient({ x: main.x, y: main.y });
    this.initialCursorAngleDeg = (Math.atan2(
      clientY - this.rotationCenterClient.y,
      clientX - this.rotationCenterClient.x,
    ) * 180) / Math.PI;
    this.rotationCursorVisible.set(pointerType !== 'touch');
    this.mode.set('pointer-rotate');
    return true;
  }

  /**
   * Updates the active pointer-driven rotation gesture.
   *
   * @param clientX Pointer X coordinate in client pixels.
   * @param clientY Pointer Y coordinate in client pixels.
   * @param modifiers Active keyboard modifier flags for angle snapping.
   */
  public updatePointerRotate(clientX: number, clientY: number, modifiers: RotationModifiers): void {
    if (this.mode() !== 'pointer-rotate') {
      return;
    }

    this.pointerClientPos.set({ x: clientX, y: clientY });
    this.applyRotationFromClient(clientX, clientY, modifiers);
  }

  /**
   * Finishes the active pointer-driven rotation gesture and records an undo command if changed.
   */
  public endPointerRotate(): void {
    if (this.mode() !== 'pointer-rotate') {
      return;
    }

    this.finalizeRotation();
  }

  /**
   * Updates snapping immediately when modifier keys are pressed or released during rotation.
   *
   * @param modifiers Current modifier key state.
   */
  public refreshRotationSnap(modifiers: RotationModifiers): void {
    if (!this.isRotating()) {
      return;
    }

    const pointer = this.pointerClientPos();
    this.applyRotationFromClient(pointer.x, pointer.y, modifiers);
  }

  /**
   * Rotates all unlocked rotatable selected graphemes clockwise to the next multiple of `snapAngle`.
   *
   * @param snapAngle Snap step in degrees (typically `5` or `45`).
   */
  public stepRotateSelected(snapAngle: number): void {
    const entries: RotateCommandEntry[] = [];
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();

    for (const grapheme of this.selectionService.selectedGraphemes()) {
      if (!grapheme.locked && this.specsService.isRotatable(grapheme)) {
        const oldAngle = this.specsService.getRotation(grapheme);
        const newAngle = this.specsService.normalizeAngle(Math.floor((oldAngle + snapAngle) / snapAngle) * snapAngle);
        if (newAngle !== oldAngle) {
          entries.push({ id: grapheme.id, oldAngle, newAngle });
          updates.set(grapheme.id, (current) => this.applyAngleToGrapheme(current, newAngle));
        }
      }
    }

    if (entries.length > 0) {
      this.documentService.updateGraphemes(updates);
      this.undoRedoService.execute(new RotateGraphemesCommand('Rotacionar grafemas', entries, this.documentService));
    }
  }

  /**
   * Begins Blender-style keyboard modal movement (`G` / `M`).
   */
  public startKeyboardMove(): void {
    const mode = this.mode();
    if (
      !this.selectionService.hasSelection() ||
      mode === 'keyboard-move' ||
      mode === 'pointer-move' ||
      mode === 'pointer-rotate'
    ) {
      return;
    }

    if (mode === 'keyboard-rotate') {
      this.cancelKeyboardTransform();
    }

    const entries: MoveCommandEntry[] = [];
    for (const grapheme of this.selectionService.selectedGraphemes()) {
      if (!grapheme.locked) {
        entries.push({
          id: grapheme.id,
          fromX: grapheme.x,
          fromY: grapheme.y,
          toX: grapheme.x,
          toY: grapheme.y,
        });
      }
    }

    if (entries.length === 0) {
      return;
    }

    this.keyboardMoveStartClient = this.pointerClientPos();
    this.axisConstraint.set('none');
    this.moveStartEntries.set(entries);
    this.mode.set('keyboard-move');
  }

  /**
   * Toggles axis constraint (`X` or `Y`) during modal keyboard movement.
   *
   * @param axis Axis to constrain to (pressing the active axis clears the constraint).
   */
  public toggleAxisConstraint(axis: 'x' | 'y'): void {
    if (this.mode() !== 'keyboard-move') {
      return;
    }

    this.axisConstraint.update((current) => (current === axis ? 'none' : axis));
    const pointer = this.pointerClientPos();
    this.applyKeyboardMoveFromClient(pointer.x, pointer.y);
  }

  /**
   * Begins Blender-style keyboard modal rotation (`R`).
   */
  public startKeyboardRotate(): void {
    const main = this.selectionService.mainSelectedGrapheme();
    if (!main || this.mode() === 'pointer-move' || this.isRotating() || !this.specsService.isRotatable(main)) {
      return;
    }

    if (this.mode() === 'keyboard-move') {
      this.cancelKeyboardTransform();
    }

    const entries = this.collectRotatableEntries();
    if (entries.length === 0) {
      return;
    }

    const pointer = this.pointerClientPos();
    this.activeRotateEntries = entries;
    this.rotationCenterClient = this.viewportService.graphemeToClient({ x: main.x, y: main.y });
    this.initialCursorAngleDeg = (Math.atan2(
      pointer.y - this.rotationCenterClient.y,
      pointer.x - this.rotationCenterClient.x,
    ) * 180) / Math.PI;
    this.rotationCursorVisible.set(true);
    this.mode.set('keyboard-rotate');
  }

  /**
   * Commits the active modal keyboard transform and records an undo command.
   */
  public applyKeyboardTransform(): void {
    const mode = this.mode();
    if (mode === 'keyboard-move') {
      const changed = this.moveStartEntries().filter(
        (entry) => entry.fromX !== entry.toX || entry.fromY !== entry.toY,
      );
      this.moveStartEntries.set([]);
      this.axisConstraint.set('none');
      this.mode.set('idle');

      if (changed.length > 0) {
        this.undoRedoService.execute(new MoveGraphemesCommand('Mover grafemas', changed, this.documentService));
      }
    } else if (mode === 'keyboard-rotate') {
      this.finalizeRotation();
    }
  }

  /**
   * Cancels the active modal keyboard transform and restores original positions/angles.
   */
  public cancelKeyboardTransform(): void {
    const mode = this.mode();
    if (mode === 'keyboard-move') {
      const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
      for (const entry of this.moveStartEntries()) {
        updates.set(entry.id, (grapheme) => ({ ...grapheme, x: entry.fromX, y: entry.fromY }));
      }

      this.documentService.updateGraphemes(updates);
      this.moveStartEntries.set([]);
      this.axisConstraint.set('none');
      this.mode.set('idle');
    } else if (mode === 'keyboard-rotate') {
      const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
      for (const entry of this.activeRotateEntries) {
        updates.set(entry.id, (grapheme) => this.applyAngleToGrapheme(grapheme, entry.oldAngle));
      }

      this.documentService.updateGraphemes(updates);
      this.activeRotateEntries = [];
      this.rotationCursorVisible.set(false);
      this.mode.set('idle');
    }
  }

  /**
   * Commits an X/Y edit originating from a layers panel input with undo coalescing.
   *
   * @param id Target grapheme identifier.
   * @param fromX Original X coordinate before the edit burst.
   * @param fromY Original Y coordinate before the edit burst.
   * @param toX Final X coordinate.
   * @param toY Final Y coordinate.
   * @param coalesce Whether to coalesce consecutive edits on the same grapheme.
   */
  public commitFieldMove(
    id: GraphemeId,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    coalesce: boolean | string = false,
  ): void {
    const target = this.documentService.getById(id);
    if (!target || target.locked || (target.x === toX && target.y === toY && fromX === toX && fromY === toY)) {
      return;
    }

    const coalesceKey = typeof coalesce === 'string'
      ? coalesce
      : (coalesce ? `field-move:${id}` : null);

    this.documentService.updateGrapheme(id, (grapheme) => ({ ...grapheme, x: toX, y: toY }));
    if (coalesceKey !== null || fromX !== toX || fromY !== toY) {
      this.undoRedoService.execute(new MoveGraphemesCommand(
        'Mover grafema',
        [{ id, fromX, fromY, toX, toY }],
        this.documentService,
        coalesceKey,
      ));
    }
  }

  /**
   * Commits a rotation edit originating from a layers panel input with undo coalescing.
   *
   * @param id Target grapheme identifier.
   * @param oldAngle Original rotation before the edit burst.
   * @param newAngle Target rotation angle.
   * @param finalize Whether to round and clamp the final angle to `[0, 360)`.
   * @param coalesce Whether to coalesce consecutive edits on the same grapheme.
   */
  public commitFieldRotation(
    id: GraphemeId,
    oldAngle: number,
    newAngle: number,
    finalize: boolean,
    coalesce: boolean | string = false,
  ): void {
    const target = this.documentService.getById(id);
    if (!target || target.locked || !this.specsService.isRotatable(target)) {
      return;
    }

    const normalized = finalize
      ? this.specsService.normalizeAngle(newAngle, true, true)
      : this.specsService.normalizeAngle(newAngle, false, false);

    const coalesceKey = typeof coalesce === 'string'
      ? coalesce
      : (coalesce ? `field-rot:${id}` : null);

    this.documentService.updateGrapheme(id, (grapheme) => this.applyAngleToGrapheme(grapheme, normalized));
    if (coalesceKey !== null || oldAngle !== normalized) {
      this.undoRedoService.execute(new RotateGraphemesCommand(
        'Rotacionar grafema',
        [{ id, oldAngle, newAngle: normalized }],
        this.documentService,
        coalesceKey,
      ));
    }
  }

  /**
   * Adds a grapheme or head attachment selected from an add menu and records an undo command.
   *
   * @param category Menu category selected.
   * @param itemId Selected catalog item ID or preset index.
   * @param worldPosition World coordinate where a new grapheme should be placed.
   */
  public addGraphemeFromMenu(category: AddMenuCategory, itemId: number, worldPosition: Point2D): void {
    if (category === 'attach') {
      const mainId = this.selectionService.mainSelectedId();
      if (mainId !== null) {
        this.addAttachment(mainId, itemId);
      }

      return;
    }

    let created: Grapheme;
    switch (category) {
      case 'handconf':
        created = this.documentService.createHandconf(itemId, worldPosition.x, worldPosition.y, 0, false);
        break;
      case 'faceexp': {
        const preset = this.specsService.getFacialExpressionPreset(itemId);
        created = this.documentService.createHead(worldPosition.x, worldPosition.y, preset.attachmentIds);
        break;
      }
      case 'location': {
        const preset = this.specsService.getLocationPreset(itemId);
        created = preset.type === 'location'
          ? this.documentService.createLocation(preset.specId, worldPosition.x, worldPosition.y)
          : this.documentService.createHead(worldPosition.x, worldPosition.y, preset.attachmentIds);
        break;
      }
      case 'movement':
        created = this.documentService.createMovement(itemId, worldPosition.x, worldPosition.y);
        break;
      case 'plane':
        created = this.documentService.createPlane(worldPosition.x, worldPosition.y);
        break;
    }

    const previousSelection = [...this.selectionService.selectedIds()];
    const previousMain = this.selectionService.mainSelectedId();
    const inserted = this.documentService.appendGraphemes([created]);
    this.selectionService.selectOnly(created.id);

    this.undoRedoService.execute(new AddGraphemesCommand(
      `Adicionar ${this.specsService.getDisplayName(created)}`,
      inserted,
      this.documentService,
      this.selectionService,
      previousSelection,
      previousMain,
      [created.id],
      created.id,
    ));
  }

  /**
   * Adds an attachment to a `head` grapheme and records an undo command if not already present.
   *
   * @param headId Parent head grapheme ID.
   * @param attachmentId Attachment parameter ID to add.
   */
  public addAttachment(headId: GraphemeId, attachmentId: number): void {
    const grapheme = this.documentService.getById(headId);
    if (!grapheme || grapheme.type !== 'head' || grapheme.locked) {
      return;
    }

    if (grapheme.attachmentIds.includes(attachmentId)) {
      return;
    }

    this.documentService.updateGrapheme(headId, (current) => (
      current.type === 'head'
        ? { ...current, attachmentIds: [...current.attachmentIds, attachmentId] }
        : current
    ));

    this.undoRedoService.execute(new ModifyHeadAttachmentCommand(
      'Adicionar anexo',
      headId,
      attachmentId,
      'add',
      this.documentService,
      this.selectionService,
    ));
  }

  /**
   * Removes the currently selected attachment from the main selected `head` grapheme.
   */
  public removeSelectedAttachment(): void {
    const main = this.selectionService.mainSelectedGrapheme();
    const attachmentId = this.selectionService.selectedAttachmentId();
    if (!main || main.type !== 'head' || main.locked || attachmentId === null) {
      return;
    }

    this.documentService.updateGrapheme(main.id, (current) => (
      current.type === 'head'
        ? { ...current, attachmentIds: current.attachmentIds.filter((id) => id !== attachmentId) }
        : current
    ));
    this.selectionService.clearAttachment();

    this.undoRedoService.execute(new ModifyHeadAttachmentCommand(
      'Remover anexo',
      main.id,
      attachmentId,
      'remove',
      this.documentService,
      this.selectionService,
    ));
  }

  /**
   * Flips a single unlocked grapheme (direct mirror or in-place location pair swap).
   *
   * @param id Target grapheme identifier.
   */
  public toggleFlip(id: GraphemeId): void {
    const grapheme = this.documentService.getById(id);
    if (!grapheme || grapheme.locked) {
      return;
    }

    this.flipGraphemesInternal([grapheme]);
  }

  /**
   * Flips all unlocked flippable selected graphemes as a single undoable command.
   */
  public flipSelected(): void {
    const targets = this.selectionService.selectedGraphemes().filter(
      (grapheme) => !grapheme.locked && this.specsService.isFlippable(grapheme),
    );
    this.flipGraphemesInternal(targets);
  }

  /**
   * Toggles the lock state of a single grapheme.
   *
   * @param id Target grapheme identifier.
   */
  public toggleLock(id: GraphemeId): void {
    const grapheme = this.documentService.getById(id);
    if (!grapheme) {
      return;
    }

    const nextLocked = !grapheme.locked;
    this.documentService.updateGrapheme(id, (current) => ({ ...current, locked: nextLocked }));
    this.undoRedoService.execute(new SetGraphemesLockCommand(
      nextLocked ? 'Bloquear grafema' : 'Desbloquear grafema',
      [{ id, oldLocked: grapheme.locked, newLocked: nextLocked }],
      this.documentService,
    ));
  }

  /**
   * Toggles lock state for the selection, driving all selected graphemes to the opposite of the main selection.
   */
  public toggleLockSelected(): void {
    const main = this.selectionService.mainSelectedGrapheme();
    if (!main) {
      return;
    }

    const nextLocked = !main.locked;
    const entries: LockCommandEntry[] = [];
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();

    for (const grapheme of this.selectionService.selectedGraphemes()) {
      entries.push({ id: grapheme.id, oldLocked: grapheme.locked, newLocked: nextLocked });
      updates.set(grapheme.id, (current) => ({ ...current, locked: nextLocked }));
    }

    this.documentService.updateGraphemes(updates);
    this.undoRedoService.execute(new SetGraphemesLockCommand(
      nextLocked ? 'Bloquear grafemas' : 'Desbloquear grafemas',
      entries,
      this.documentService,
    ));
  }

  /**
   * Duplicates a single unlocked grapheme and selects the clone.
   *
   * @param id Target grapheme identifier.
   */
  public duplicateOne(id: GraphemeId): void {
    const grapheme = this.documentService.getById(id);
    if (!grapheme || grapheme.locked) {
      return;
    }

    this.selectionService.selectOnly(id);
    this.duplicateSelected();
  }

  /**
   * Duplicates all unlocked selected graphemes, skipping locked items cleanly before updating selection or history.
   */
  public duplicateSelected(): void {
    const sources = this.selectionService.selectedGraphemes().filter((grapheme) => !grapheme.locked);
    if (sources.length === 0) {
      return;
    }

    const originalMainId = this.selectionService.mainSelectedId();
    const previousSelection = [...this.selectionService.selectedIds()];
    const clones: Grapheme[] = [];
    let nextMainId: GraphemeId | null = null;

    for (const source of sources) {
      const clone = this.documentService.cloneGrapheme(
        source,
        TransformService.DUPLICATE_OFFSET,
        TransformService.DUPLICATE_OFFSET,
      );
      clones.push(clone);
      if (source.id === originalMainId) {
        nextMainId = clone.id;
      }
    }

    const cloneIds = clones.map((clone) => clone.id);
    if (nextMainId === null) {
      nextMainId = cloneIds[cloneIds.length - 1];
    }

    const inserted = this.documentService.appendGraphemes(clones);
    this.selectionService.setSelection(cloneIds, nextMainId);

    this.undoRedoService.execute(new AddGraphemesCommand(
      clones.length === 1 ? 'Duplicar grafema' : 'Duplicar grafemas',
      inserted,
      this.documentService,
      this.selectionService,
      previousSelection,
      originalMainId,
      cloneIds,
      nextMainId,
    ));
  }

  /**
   * Deletes a single unlocked grapheme and records an undo command preserving its exact layer index.
   *
   * @param id Target grapheme identifier.
   */
  public deleteOne(id: GraphemeId): void {
    const grapheme = this.documentService.getById(id);
    if (!grapheme || grapheme.locked) {
      return;
    }

    const previousSelection = [...this.selectionService.selectedIds()];
    const previousMain = this.selectionService.mainSelectedId();
    const removed = this.documentService.removeGraphemes([id]);
    if (removed.length === 0) {
      return;
    }

    this.selectionService.deselect(id);
    this.undoRedoService.execute(new RemoveGraphemesCommand(
      'Excluir grafema',
      removed,
      this.documentService,
      this.selectionService,
      previousSelection,
      previousMain,
    ));
  }

  /**
   * Deletes all unlocked selected graphemes as a single undoable command.
   */
  public deleteSelected(): void {
    const removableIds = this.selectionService.selectedGraphemes()
      .filter((grapheme) => !grapheme.locked)
      .map((grapheme) => grapheme.id);
    if (removableIds.length === 0) {
      return;
    }

    const previousSelection = [...this.selectionService.selectedIds()];
    const previousMain = this.selectionService.mainSelectedId();
    const removed = this.documentService.removeGraphemes(removableIds);
    this.selectionService.deselectMany(removableIds);

    this.undoRedoService.execute(new RemoveGraphemesCommand(
      removed.length === 1 ? 'Excluir grafema' : 'Excluir grafemas',
      removed,
      this.documentService,
      this.selectionService,
      previousSelection,
      previousMain,
    ));
  }

  /**
   * Moves a single grapheme to `targetIndex` in the render stack with undo/redo support.
   * (Internal API ready for future layer reordering UI.)
   *
   * @param id Target grapheme identifier.
   * @param targetIndex Desired zero-based render index.
   * @returns `true` if the order changed.
   */
  public moveGraphemeToIndexWithUndo(id: GraphemeId, targetIndex: number): boolean {
    const previousOrder = this.documentService.getOrder();
    if (!this.documentService.moveGraphemeToIndex(id, targetIndex)) {
      return false;
    }

    const nextOrder = this.documentService.getOrder();
    this.undoRedoService.execute(new ReorderGraphemesCommand(
      'Reordenar grafema',
      previousOrder,
      nextOrder,
      this.documentService,
    ));
    return true;
  }

  /**
   * Shifts the selected graphemes within the render stack with undo/redo support.
   * (Internal API ready for future layer reordering UI and shortcuts.)
   *
   * @param direction Desired z-order step direction.
   * @returns `true` if the order changed.
   */
  public shiftSelectedZOrderWithUndo(direction: ZOrderStepDirection): boolean {
    const ids = this.selectionService.selectedIds();
    if (ids.length === 0) {
      return false;
    }

    const previousOrder = this.documentService.getOrder();
    if (!this.documentService.moveGraphemesByStep(ids, direction)) {
      return false;
    }

    const nextOrder = this.documentService.getOrder();
    this.undoRedoService.execute(new ReorderGraphemesCommand(
      'Reordenar grafemas',
      previousOrder,
      nextOrder,
      this.documentService,
    ));
    return true;
  }

  private flipGraphemesInternal(targets: readonly Grapheme[]): void {
    if (targets.length === 0) {
      return;
    }

    const entries: FlipCommandEntry[] = [];
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();

    for (const grapheme of targets) {
      if (grapheme.type === 'handconf' || grapheme.type === 'movement') {
        const toFlipped = !grapheme.flipped;
        const toRotation = this.specsService.isRotatable(grapheme)
          ? this.specsService.computeHorizontallyMirroredAngle(grapheme.rotation)
          : grapheme.rotation;

        entries.push({
          kind: 'direct',
          id: grapheme.id,
          fromFlipped: grapheme.flipped,
          toFlipped,
          fromRotation: grapheme.rotation,
          toRotation,
        });
        updates.set(grapheme.id, (current) => (
          current.type === 'handconf' || current.type === 'movement'
            ? { ...current, flipped: toFlipped, rotation: toRotation }
            : current
        ));
      } else if (grapheme.type === 'location') {
        const partnerId = this.specsService.getLocationFlipPartner(grapheme.specId);
        if (partnerId !== null) {
          entries.push({
            kind: 'location',
            id: grapheme.id,
            fromSpecId: grapheme.specId,
            toSpecId: partnerId,
          });
          updates.set(grapheme.id, (current) => (
            current.type === 'location'
              ? { ...current, specId: partnerId }
              : current
          ));
        }
      }
    }

    if (entries.length > 0) {
      this.documentService.updateGraphemes(updates);
      this.undoRedoService.execute(new FlipGraphemesCommand(
        entries.length === 1 ? 'Virar grafema' : 'Virar grafemas',
        entries,
        this.documentService,
      ));
    }
  }

  private applyKeyboardMoveFromClient(clientX: number, clientY: number): void {
    const scale = this.viewportService.scale();
    const dxWorld = (clientX - this.keyboardMoveStartClient.x) / scale;
    const dyWorld = (clientY - this.keyboardMoveStartClient.y) / scale;
    const constraint = this.axisConstraint();
    const allowX = constraint !== 'y';
    const allowY = constraint !== 'x';

    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.moveStartEntries()) {
      const nextX = allowX ? Math.round(entry.fromX + dxWorld) : entry.fromX;
      const nextY = allowY ? Math.round(entry.fromY + dyWorld) : entry.fromY;
      entry.toX = nextX;
      entry.toY = nextY;
      updates.set(entry.id, (grapheme) => ({ ...grapheme, x: nextX, y: nextY }));
    }

    this.documentService.updateGraphemes(updates);
  }

  private applyRotationFromClient(clientX: number, clientY: number, modifiers: RotationModifiers): void {
    const angle = (Math.atan2(
      clientY - this.rotationCenterClient.y,
      clientX - this.rotationCenterClient.x,
    ) * 180) / Math.PI;
    const angleDelta = angle - this.initialCursorAngleDeg;
    const snapAngle = this.resolveSnapAngle(modifiers);

    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.activeRotateEntries) {
      const rawAngle = entry.oldAngle + angleDelta;
      const snapped = snapAngle !== null ? Math.round(rawAngle / snapAngle) * snapAngle : rawAngle;
      const nextAngle = this.specsService.normalizeAngle(snapped);
      entry.newAngle = nextAngle;
      updates.set(entry.id, (grapheme) => this.applyAngleToGrapheme(grapheme, nextAngle));
    }

    this.documentService.updateGraphemes(updates);
  }

  private finalizeRotation(): void {
    const changed = this.activeRotateEntries.filter((entry) => entry.oldAngle !== entry.newAngle);
    this.activeRotateEntries = [];
    this.rotationCursorVisible.set(false);
    this.mode.set('idle');

    if (changed.length > 0) {
      this.undoRedoService.execute(new RotateGraphemesCommand('Rotacionar grafemas', changed, this.documentService));
    }
  }

  private collectRotatableEntries(): RotateCommandEntry[] {
    const entries: RotateCommandEntry[] = [];
    for (const grapheme of this.selectionService.selectedGraphemes()) {
      if (!grapheme.locked && this.specsService.isRotatable(grapheme)) {
        const angle = this.specsService.getRotation(grapheme);
        entries.push({
          id: grapheme.id,
          oldAngle: angle,
          newAngle: angle,
        });
      }
    }

    return entries;
  }

  private resolveSnapAngle(modifiers: RotationModifiers): number | null {
    if (modifiers.ctrlKey || modifiers.metaKey) {
      return 5;
    }

    if (modifiers.shiftKey) {
      return 45;
    }

    if (modifiers.altKey) {
      return 90;
    }

    return null;
  }

  private applyAngleToGrapheme(grapheme: Grapheme, angle: number): Grapheme {
    if (grapheme.type === 'handconf' || grapheme.type === 'movement' || grapheme.type === 'plane') {
      return { ...grapheme, rotation: angle };
    }

    return grapheme;
  }
}
