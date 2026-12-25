import { type IndexedGrapheme, SignDocumentService } from '../../sign-document/sign-document';
import { SelectionService } from '../../selection/selection';
import { type Grapheme, type GraphemeId } from '../../grapheme-specs/grapheme.interface';
import { type UndoCommand, type UndoCommandCategory } from '../undo-state.interface';

export interface MoveCommandEntry {
  readonly id: GraphemeId,
  readonly fromX: number,
  readonly fromY: number,
  toX: number,
  toY: number,
}

export interface RotateCommandEntry {
  readonly id: GraphemeId,
  readonly oldAngle: number,
  newAngle: number,
}

export type FlipCommandEntry =
  | {
    readonly kind: 'direct',
    readonly id: GraphemeId,
    readonly fromFlipped: boolean,
    readonly toFlipped: boolean,
    readonly fromRotation: number,
    readonly toRotation: number,
  } |
  {
    readonly kind: 'location',
    readonly id: GraphemeId,
    readonly fromSpecId: number,
    readonly toSpecId: number,
  };

export interface LockCommandEntry {
  readonly id: GraphemeId,
  readonly oldLocked: boolean,
  readonly newLocked: boolean,
}

/**
 * Records addition of one or more graphemes at specific layer indices.
 */
export class AddGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'document';

  constructor(
    public readonly description: string,
    private readonly entries: readonly IndexedGrapheme[],
    private readonly documentService: SignDocumentService,
    private readonly selectionService: SelectionService,
    private readonly previousSelection: readonly GraphemeId[],
    private readonly previousMainSelection: GraphemeId | null,
    private readonly nextSelection: readonly GraphemeId[],
    private readonly nextMainSelection: GraphemeId | null,
  ) {
  }

  public undo(): void {
    this.documentService.removeGraphemes(this.entries.map((entry) => entry.grapheme.id));
    this.selectionService.setSelection(this.previousSelection, this.previousMainSelection);
  }

  public redo(): void {
    this.documentService.insertGraphemesAt(this.entries);
    this.selectionService.setSelection(this.nextSelection, this.nextMainSelection);
  }
}

/**
 * Records removal of one or more graphemes while preserving exact indices for restoration.
 */
export class RemoveGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'document';

  constructor(
    public readonly description: string,
    private readonly entries: readonly IndexedGrapheme[],
    private readonly documentService: SignDocumentService,
    private readonly selectionService: SelectionService,
    private readonly previousSelection: readonly GraphemeId[],
    private readonly previousMainSelection: GraphemeId | null,
  ) {
  }

  public undo(): void {
    this.documentService.insertGraphemesAt(this.entries);
    this.selectionService.setSelection(this.previousSelection, this.previousMainSelection);
  }

  public redo(): void {
    this.documentService.removeGraphemes(this.entries.map((entry) => entry.grapheme.id));
    this.selectionService.pruneMissingIds();
  }
}

/**
 * Records a permutation of the canonical grapheme render/layer order.
 */
export class ReorderGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'order';

  constructor(
    public readonly description: string,
    private readonly previousOrder: readonly GraphemeId[],
    private nextOrder: readonly GraphemeId[],
    private readonly documentService: SignDocumentService,
    private readonly coalesceKey: string | null = null,
  ) {
  }

  public undo(): void {
    this.documentService.reorderGraphemes(this.previousOrder);
  }

  public redo(): void {
    this.documentService.reorderGraphemes(this.nextOrder);
  }

  public mergeWith(nextCommand: UndoCommand): boolean {
    if (
      this.coalesceKey !== null &&
      nextCommand instanceof ReorderGraphemesCommand &&
      nextCommand.coalesceKey === this.coalesceKey
    ) {
      this.nextOrder = nextCommand.nextOrder;
      return true;
    }

    return false;
  }
}

/**
 * Records translation of one or more graphemes with optional coalescing for continuous input edits.
 */
export class MoveGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'transform';

  constructor(
    public readonly description: string,
    private readonly entries: readonly MoveCommandEntry[],
    private readonly documentService: SignDocumentService,
    private readonly coalesceKey: string | null = null,
  ) {
  }

  public undo(): void {
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.entries) {
      updates.set(entry.id, (grapheme) => ({
        ...grapheme,
        x: entry.fromX,
        y: entry.fromY,
      }));
    }

    this.documentService.updateGraphemes(updates);
  }

  public redo(): void {
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.entries) {
      updates.set(entry.id, (grapheme) => ({
        ...grapheme,
        x: entry.toX,
        y: entry.toY,
      }));
    }

    this.documentService.updateGraphemes(updates);
  }

  public mergeWith(nextCommand: UndoCommand): boolean {
    if (
      this.coalesceKey === null ||
      !(nextCommand instanceof MoveGraphemesCommand) ||
      nextCommand.coalesceKey !== this.coalesceKey ||
      nextCommand.entries.length !== this.entries.length
    ) {
      return false;
    }

    for (let i = 0; i < this.entries.length; i++) {
      if (this.entries[i].id !== nextCommand.entries[i].id) {
        return false;
      }
    }

    for (let i = 0; i < this.entries.length; i++) {
      this.entries[i].toX = nextCommand.entries[i].toX;
      this.entries[i].toY = nextCommand.entries[i].toY;
    }

    return true;
  }
}

/**
 * Records rotation of one or more rotatable graphemes with optional coalescing.
 */
export class RotateGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'transform';

  constructor(
    public readonly description: string,
    private readonly entries: readonly RotateCommandEntry[],
    private readonly documentService: SignDocumentService,
    private readonly coalesceKey: string | null = null,
  ) {
  }

  public undo(): void {
    this.applyAngles(false);
  }

  public redo(): void {
    this.applyAngles(true);
  }

  public mergeWith(nextCommand: UndoCommand): boolean {
    if (
      this.coalesceKey === null ||
      !(nextCommand instanceof RotateGraphemesCommand) ||
      nextCommand.coalesceKey !== this.coalesceKey ||
      nextCommand.entries.length !== this.entries.length
    ) {
      return false;
    }

    for (let i = 0; i < this.entries.length; i++) {
      if (this.entries[i].id !== nextCommand.entries[i].id) {
        return false;
      }
    }

    for (let i = 0; i < this.entries.length; i++) {
      this.entries[i].newAngle = nextCommand.entries[i].newAngle;
    }

    return true;
  }

  private applyAngles(useNew: boolean): void {
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.entries) {
      const targetAngle = useNew ? entry.newAngle : entry.oldAngle;
      updates.set(entry.id, (grapheme) => {
        if (grapheme.type === 'handconf' || grapheme.type === 'movement' || grapheme.type === 'plane') {
          return { ...grapheme, rotation: targetAngle };
        }

        return grapheme;
      });
    }

    this.documentService.updateGraphemes(updates);
  }
}

/**
 * Records direct horizontal flips (including mirrored rotation angles) and in-place location pair swaps.
 */
export class FlipGraphemesCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'transform';

  constructor(
    public readonly description: string,
    private readonly entries: readonly FlipCommandEntry[],
    private readonly documentService: SignDocumentService,
  ) {
  }

  public undo(): void {
    this.apply(false);
  }

  public redo(): void {
    this.apply(true);
  }

  private apply(useTarget: boolean): void {
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.entries) {
      if (entry.kind === 'direct') {
        const flipped = useTarget ? entry.toFlipped : entry.fromFlipped;
        const rotation = useTarget ? entry.toRotation : entry.fromRotation;
        updates.set(entry.id, (grapheme) => {
          if (grapheme.type === 'handconf' || grapheme.type === 'movement') {
            return { ...grapheme, flipped, rotation };
          }

          return grapheme;
        });
      } else {
        const specId = useTarget ? entry.toSpecId : entry.fromSpecId;
        updates.set(entry.id, (grapheme) => {
          if (grapheme.type === 'location') {
            return { ...grapheme, specId };
          }

          return grapheme;
        });
      }
    }

    this.documentService.updateGraphemes(updates);
  }
}

/**
 * Records lock state changes for one or more graphemes.
 */
export class SetGraphemesLockCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'document';

  constructor(
    public readonly description: string,
    private readonly entries: readonly LockCommandEntry[],
    private readonly documentService: SignDocumentService,
  ) {
  }

  public undo(): void {
    this.apply(false);
  }

  public redo(): void {
    this.apply(true);
  }

  private apply(useNew: boolean): void {
    const updates = new Map<GraphemeId, (grapheme: Grapheme) => Grapheme>();
    for (const entry of this.entries) {
      const locked = useNew ? entry.newLocked : entry.oldLocked;
      updates.set(entry.id, (grapheme) => ({ ...grapheme, locked }));
    }

    this.documentService.updateGraphemes(updates);
  }
}

/**
 * Records adding or removing an attachment on a `HeadGrapheme`.
 */
export class ModifyHeadAttachmentCommand implements UndoCommand {
  public readonly category: UndoCommandCategory = 'attachment';

  constructor(
    public readonly description: string,
    private readonly graphemeId: GraphemeId,
    private readonly attachmentId: number,
    private readonly operation: 'add' | 'remove',
    private readonly documentService: SignDocumentService,
    private readonly selectionService: SelectionService,
  ) {
  }

  public undo(): void {
    this.apply(this.operation === 'add' ? 'remove' : 'add');
  }

  public redo(): void {
    this.apply(this.operation);
  }

  private apply(operation: 'add' | 'remove'): void {
    this.documentService.updateGrapheme(this.graphemeId, (grapheme) => {
      if (grapheme.type !== 'head') {
        return grapheme;
      }

      if (operation === 'add') {
        if (grapheme.attachmentIds.includes(this.attachmentId)) {
          return grapheme;
        }

        return {
          ...grapheme,
          attachmentIds: [...grapheme.attachmentIds, this.attachmentId],
        };
      }

      return {
        ...grapheme,
        attachmentIds: grapheme.attachmentIds.filter((id) => id !== this.attachmentId),
      };
    });

    this.selectionService.pruneMissingIds();
  }
}
