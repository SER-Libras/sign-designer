# Undo/Redo Architecture

`UndoRedoService` implements a command-based history stack (`UndoCommand`, `CompoundUndoCommand`, optional `mergeWith` coalescing, and transactional `runInTransaction`) with reactive signals (`canUndo`, `canRedo`, `lastUndoDescription`, `lastRedoDescription`, `isDirty`).

## Branch-Aware Dirty Tracking
Instead of counting edits with an integer, `UndoRedoService` tracks a reference to the command at the last saved/exported head (`savedCommand`). If the user saves, undoes, and executes a diverging command that discards the saved command from the redo stack, `savedCommand` becomes `UNREACHABLE_SAVE_STATE`, ensuring `isDirty()` stays `true` until the next save.

## Commands
All concrete domain commands live in `commands/grapheme-commands.ts`:
- `AddGraphemesCommand`
- `RemoveGraphemesCommand` (restores exact layer indices on undo)
- `ReorderGraphemesCommand` (stores ID permutations and marks document dirty)
- `MoveGraphemesCommand` (supports input coalescing)
- `RotateGraphemesCommand` (supports input coalescing)
- `FlipGraphemesCommand` (handles direct horizontal mirror + in-place location pair swap)
- `SetGraphemesLockCommand`
- `ModifyHeadAttachmentCommand`
