import { DestroyRef, Service, computed, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  type UndoCommand,
  type UndoCommandCategory,
  type UndoHistoryOptions,
} from './undo-state.interface';

const UNREACHABLE_SAVE_STATE = Symbol('UNREACHABLE_SAVE_STATE');

/**
 * Compound undo command grouping multiple atomic commands into a single transactional entry.
 */
export class CompoundUndoCommand implements UndoCommand {
  constructor(
    public readonly description: string,
    public readonly category: UndoCommandCategory,
    public readonly subCommands: readonly UndoCommand[],
  ) {
  }

  /**
   * Reverts all sub-commands in reverse order of execution.
   */
  public async undo(): Promise<void> {
    for (let i = this.subCommands.length - 1; i >= 0; i--) {
      await this.subCommands[i].undo();
    }
  }

  /**
   * Re-applies all sub-commands in forward order of execution.
   */
  public async redo(): Promise<void> {
    for (const command of this.subCommands) {
      await command.redo();
    }
  }

  /**
   * Discards all grouped sub-commands and triggers their cleanup hooks.
   */
  public destroy(): void {
    for (const command of this.subCommands) {
      command.destroy?.();
    }
  }
}

/**
 * Central orchestrator for application-wide Undo/Redo command stacks.
 * Provides reactive status signals, command coalescing, transactional grouping,
 * and branch-aware dirty tracking synced with the document title (`*`).
 */
@Service()
export class UndoRedoService {
  private readonly titleService = inject(Title);
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  private maxHistoryLength = 500;

  /** Signal holding the current undo command stack. */
  public readonly undoStack = signal<readonly UndoCommand[]>([]);

  /** Signal holding the current redo command stack. */
  public readonly redoStack = signal<readonly UndoCommand[]>([]);

  /** Whether an undo operation is currently available. */
  public readonly canUndo = computed<boolean>(() => this.undoStack().length > 0);

  /** Whether a redo operation is currently available. */
  public readonly canRedo = computed<boolean>(() => this.redoStack().length > 0);

  /** Description of the topmost undo command, or `null` if unavailable. */
  public readonly lastUndoDescription = computed<string | null>(() => this.undoStack().at(-1)?.description ?? null);

  /** Description of the topmost redo command, or `null` if unavailable. */
  public readonly lastRedoDescription = computed<string | null>(() => this.redoStack().at(-1)?.description ?? null);

  /** Lock indicating an undo or redo action is actively running to prevent re-entrancy. */
  public readonly isOperating = signal<boolean>(false);

  /**
   * Command reference representing the last saved state (`null` means the empty initial stack,
   * and `UNREACHABLE_SAVE_STATE` indicates the saved branch was evicted or overwritten).
   */
  private readonly savedCommand = signal<UndoCommand | null | typeof UNREACHABLE_SAVE_STATE>(null);

  /** Whether the document currently differs from its last saved/exported command state. */
  public readonly isDirty = computed<boolean>(() => {
    const top = this.undoStack().at(-1) ?? null;
    return top !== this.savedCommand();
  });

  private currentTransaction: {
    description: string,
    category: UndoCommandCategory,
    commands: UndoCommand[],
  } | null = null;

  constructor() {
    effect(() => {
      const dirty = this.isDirty();
      const currentTitle = this.titleService.getTitle();
      const nextTitle = dirty
        ? currentTitle.replace(/\**$/, '*')
        : currentTitle.replace(/\*+$/, '');
      if (nextTitle !== currentTitle) {
        this.titleService.setTitle(nextTitle);
      }
    });

    this.destroyRef?.onDestroy(() => {
      this.clear();
    });
  }

  /**
   * Configures history stack options such as maximum capacity.
   *
   * @param options History configuration options.
   */
  public configure(options: UndoHistoryOptions): void {
    if (options.maxHistoryLength && options.maxHistoryLength > 0) {
      this.maxHistoryLength = options.maxHistoryLength;
      this.truncateHistoryIfNeeded();
    }
  }

  /**
   * Records a new undoable command after its initial domain mutation has been applied.
   * If a transaction is active, collects it into that transaction.
   * If the topmost command coalesces with it, merges in place without growing the stack.
   *
   * @param command The command to record.
   */
  public execute(command: UndoCommand): void {
    if (this.isOperating()) {
      return;
    }

    if (this.currentTransaction) {
      this.currentTransaction.commands.push(command);
      return;
    }

    const currentUndo = [...this.undoStack()];
    const topCommand = currentUndo.at(-1);

    if (topCommand?.mergeWith && topCommand.mergeWith(command)) {
      if (this.savedCommand() === topCommand) {
        this.savedCommand.set(UNREACHABLE_SAVE_STATE);
      }

      this.undoStack.set([...currentUndo]);
      this.clearRedoStack();
      return;
    }

    currentUndo.push(command);
    if (currentUndo.length > this.maxHistoryLength) {
      const evicted = currentUndo.shift();
      if (evicted && evicted === this.savedCommand()) {
        this.savedCommand.set(UNREACHABLE_SAVE_STATE);
      }

      evicted?.destroy?.();
    }

    this.undoStack.set(currentUndo);
    this.clearRedoStack();
  }

  /**
   * Reverts the most recent command on the undo stack.
   */
  public async undo(): Promise<void> {
    if (!this.canUndo() || this.isOperating()) {
      return;
    }

    const currentUndo = [...this.undoStack()];
    const commandToUndo = currentUndo.pop()!;
    this.undoStack.set(currentUndo);

    this.isOperating.set(true);
    try {
      await commandToUndo.undo();
      this.redoStack.update((redo) => [...redo, commandToUndo]);
    } catch (error: unknown) {
      this.undoStack.update((undo) => [...undo, commandToUndo]);
      throw error;
    } finally {
      this.isOperating.set(false);
    }
  }

  /**
   * Re-applies the most recent reverted command on the redo stack.
   */
  public async redo(): Promise<void> {
    if (!this.canRedo() || this.isOperating()) {
      return;
    }

    const currentRedo = [...this.redoStack()];
    const commandToRedo = currentRedo.pop()!;
    this.redoStack.set(currentRedo);

    this.isOperating.set(true);
    try {
      await commandToRedo.redo();
      this.undoStack.update((undo) => [...undo, commandToRedo]);
    } catch (error: unknown) {
      this.redoStack.update((redo) => [...redo, commandToRedo]);
      throw error;
    } finally {
      this.isOperating.set(false);
    }
  }

  /**
   * Groups all commands recorded within the callback into a single atomic `CompoundUndoCommand`.
   *
   * @param description Human-readable description for the composite action.
   * @param category Domain category of the transaction.
   * @param fn Callback executing the domain actions.
   */
  public async runInTransaction(
    description: string,
    category: UndoCommandCategory,
    fn: () => void | Promise<void>,
  ): Promise<void> {
    if (this.currentTransaction) {
      await fn();
      return;
    }

    this.currentTransaction = {
      description,
      category,
      commands: [],
    };

    let errorOccurred = false;
    try {
      await fn();
    } catch (error) {
      errorOccurred = true;
      const transaction = this.currentTransaction;
      if (transaction) {
        for (let i = transaction.commands.length - 1; i >= 0; i--) {
          try {
            await transaction.commands[i].undo();
          } catch {
            // Ignore rollback errors during failure handling.
          }

          transaction.commands[i].destroy?.();
        }
      }

      throw error;
    } finally {
      const transaction = this.currentTransaction;
      this.currentTransaction = null;

      if (!errorOccurred && transaction && transaction.commands.length > 0) {
        if (transaction.commands.length === 1) {
          this.execute(transaction.commands[0]);
        } else {
          this.execute(new CompoundUndoCommand(transaction.description, transaction.category, transaction.commands));
        }
      }
    }
  }

  /**
   * Marks the current history head as clean/saved (for example, after exporting SVG).
   */
  public markSaved(): void {
    this.savedCommand.set(this.undoStack().at(-1) ?? null);
  }

  /**
   * Clears both undo and redo stacks and resets the saved state reference.
   */
  public clear(): void {
    for (const command of this.undoStack()) {
      command.destroy?.();
    }

    this.clearRedoStack();
    this.undoStack.set([]);
    this.savedCommand.set(null);
  }

  private clearRedoStack(): void {
    const redo = this.redoStack();
    if (redo.length > 0) {
      const saved = this.savedCommand();
      if (saved !== UNREACHABLE_SAVE_STATE && saved !== null && redo.includes(saved)) {
        this.savedCommand.set(UNREACHABLE_SAVE_STATE);
      }

      if (saved === null) {
        this.savedCommand.set(UNREACHABLE_SAVE_STATE);
      }

      for (const command of redo) {
        command.destroy?.();
      }

      this.redoStack.set([]);
    }
  }

  private truncateHistoryIfNeeded(): void {
    const current = [...this.undoStack()];
    if (current.length > this.maxHistoryLength) {
      const evicted = current.slice(0, current.length - this.maxHistoryLength);
      const saved = this.savedCommand();
      for (const command of evicted) {
        if (command === saved) {
          this.savedCommand.set(UNREACHABLE_SAVE_STATE);
        }

        command.destroy?.();
      }

      this.undoStack.set(current.slice(current.length - this.maxHistoryLength));
    }
  }
}
