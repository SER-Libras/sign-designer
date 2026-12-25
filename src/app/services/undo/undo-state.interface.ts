/**
 * Domain category for undo/redo commands.
 */
export type UndoCommandCategory = 'document' | 'transform' | 'order' | 'attachment';

/**
 * Interface representing an executable, undoable, and redoable command.
 */
export interface UndoCommand {

  /** Human-readable description of the user action in Portuguese. */
  readonly description: string,

  /** Domain category for filtering or diagnostics. */
  readonly category: UndoCommandCategory,

  /** Reverts the action executed by this command. */
  undo(): void | Promise<void>,

  /** Re-applies the action reverted by this command. */
  redo(): void | Promise<void>,

  /**
   * Optional hook to coalesce rapid consecutive micro-actions (for example, typing in a numeric input).
   * Returns `true` if `nextCommand` was merged into this command without pushing a new stack entry.
   */
  mergeWith?(nextCommand: UndoCommand): boolean,

  /**
   * Optional lifecycle hook invoked when the command is evicted from history or discarded.
   */
  destroy?(): void,
}

/**
 * Configuration options for the undo/redo history stack.
 */
export interface UndoHistoryOptions {

  /** Maximum number of commands preserved in the undo stack. Defaults to 500. */
  maxHistoryLength?: number,
}
