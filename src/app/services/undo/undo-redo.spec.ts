import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { CompoundUndoCommand, UndoRedoService } from './undo-redo';
import { type UndoCommand, type UndoCommandCategory } from './undo-state.interface';

function createStubCommand(
  description: string,
  hooks: {
    undo?: () => void | Promise<void>,
    redo?: () => void | Promise<void>,
    destroy?: () => void,
    mergeKey?: string,
    category?: UndoCommandCategory,
  } = {},
): UndoCommand & { value: number } {
  const command = {
    description,
    category: hooks.category ?? 'document',
    value: 1,
    undo: hooks.undo ?? (() => undefined),
    redo: hooks.redo ?? (() => undefined),
    destroy: hooks.destroy,
    mergeWith: hooks.mergeKey
      ? (next: UndoCommand): boolean => {
        if ('value' in next && next.description === description) {
          command.value += (next as { value: number }).value;
          return true;
        }

        return false;
      }
      : undefined,
  };
  return command;
}

describe('UndoRedoService', () => {
  let service: UndoRedoService;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    title = TestBed.inject(Title);
    title.setTitle('SER-Libras');
    service = TestBed.inject(UndoRedoService);
  });

  it('should execute, undo, redo, and sync dirty asterisk to document title', async () => {
    const log: string[] = [];
    const cmd = createStubCommand('Adicionar', {
      undo: () => {
        log.push('undo');
      },
      redo: () => {
        log.push('redo');
      },
    });

    TestBed.tick();
    expect(service.isDirty()).toBe(false);
    expect(service.canUndo()).toBe(false);
    expect(service.canRedo()).toBe(false);
    expect(service.lastUndoDescription()).toBeNull();
    expect(service.lastRedoDescription()).toBeNull();
    expect(title.getTitle()).toBe('SER-Libras');

    service.execute(cmd);
    TestBed.tick();
    expect(service.canUndo()).toBe(true);
    expect(service.lastUndoDescription()).toBe('Adicionar');
    expect(service.isDirty()).toBe(true);
    expect(title.getTitle()).toBe('SER-Libras*');

    await service.undo();
    TestBed.tick();
    expect(log).toEqual(['undo']);
    expect(service.canUndo()).toBe(false);
    expect(service.canRedo()).toBe(true);
    expect(service.lastRedoDescription()).toBe('Adicionar');
    expect(service.isDirty()).toBe(false);
    expect(title.getTitle()).toBe('SER-Libras');

    await service.redo();
    TestBed.tick();
    expect(log).toEqual(['undo', 'redo']);
    expect(service.isDirty()).toBe(true);
    expect(title.getTitle()).toBe('SER-Libras*');

    service.markSaved();
    TestBed.tick();
    expect(service.isDirty()).toBe(false);
    expect(title.getTitle()).toBe('SER-Libras');
  });

  it('should keep initial empty saved state reachable across branches until evicted', async () => {
    const a = createStubCommand('A');
    const b = createStubCommand('B');

    service.execute(a);
    expect(service.isDirty()).toBe(true);

    await service.undo();
    expect(service.isDirty()).toBe(false);

    // Executing B clears redo stack containing A, but null root state is still reachable.
    service.execute(b);
    expect(service.isDirty()).toBe(true);

    await service.undo();
    expect(service.isDirty()).toBe(false);
  });

  it('should mark initial empty saved state unreachable when oldest command is evicted', async () => {
    const destroyed: string[] = [];
    service.configure({ maxHistoryLength: 2 });

    service.execute(createStubCommand('A', {
      destroy: () => {
        destroyed.push('A');
      },
    }));
    service.execute(createStubCommand('B', {
      destroy: () => {
        destroyed.push('B');
      },
    }));
    service.execute(createStubCommand('C', {
      destroy: () => {
        destroyed.push('C');
      },
    }));

    expect(destroyed).toEqual(['A']);
    await service.undo();
    await service.undo();
    expect(service.canUndo()).toBe(false);
    expect(service.isDirty()).toBe(true);
  });

  it('should mark savedCommand unreachable when evicted by configure or execute or mutated by merge', async () => {
    const destroyed: string[] = [];
    const cmdA = createStubCommand('A', {
      destroy: () => {
        destroyed.push('A');
      },
    });
    const cmdB = createStubCommand('B');
    const cmdC = createStubCommand('C');

    service.execute(cmdA);
    service.markSaved();
    expect(service.isDirty()).toBe(false);

    service.execute(cmdB);
    service.execute(cmdC);
    service.configure({ maxHistoryLength: 2 });
    expect(destroyed).toEqual(['A']);
    await service.undo();
    await service.undo();
    expect(service.isDirty()).toBe(true);

    // Merging into the saved command invalidates the saved state reference.
    service.clear();
    const merge1 = createStubCommand('Move', { mergeKey: 'move' });
    const merge2 = createStubCommand('Move', { mergeKey: 'move' });
    service.execute(merge1);
    service.markSaved();
    expect(service.isDirty()).toBe(false);

    service.execute(merge2);
    expect(merge1.value).toBe(2);
    expect(service.undoStack().length).toBe(1);
    expect(service.isDirty()).toBe(true);
  });

  it('should group multiple commands in runInTransaction and flatten nested transactions', async () => {
    const log: string[] = [];
    const c1 = createStubCommand('C1', {
      undo: () => {
        log.push('undo-1');
      },
      redo: () => {
        log.push('redo-1');
      },
      destroy: () => {
        log.push('destroy-1');
      },
    });
    const c2 = createStubCommand('C2', {
      undo: () => {
        log.push('undo-2');
      },
      redo: () => {
        log.push('redo-2');
      },
      destroy: () => {
        log.push('destroy-2');
      },
    });

    await service.runInTransaction('Outer', 'document', async () => {
      service.execute(c1);
      await service.runInTransaction('Inner', 'document', () => {
        service.execute(c2);
      });
    });

    expect(service.undoStack().length).toBe(1);
    expect(service.undoStack()[0]).toBeInstanceOf(CompoundUndoCommand);

    await service.undo();
    expect(log).toEqual(['undo-2', 'undo-1']);

    await service.redo();
    expect(log).toEqual(['undo-2', 'undo-1', 'redo-1', 'redo-2']);

    service.clear();
    expect(log).toEqual(['undo-2', 'undo-1', 'redo-1', 'redo-2', 'destroy-1', 'destroy-2']);
    expect(service.isDirty()).toBe(false);
  });

  it('should push single command unwrapped and roll back transaction on error', async () => {
    const single = createStubCommand('Single');
    await service.runInTransaction('Single Tx', 'document', () => {
      service.execute(single);
    });
    expect(service.undoStack()[0]).toBe(single);

    const log: string[] = [];
    const tx1 = createStubCommand('T1', {
      undo: () => {
        log.push('undo-1');
      },
      destroy: () => {
        log.push('destroy-1');
      },
    });
    const tx2 = createStubCommand('T2', {
      undo: () => {
        throw new Error('rollback error ignored');
      },
      destroy: () => {
        log.push('destroy-2');
      },
    });

    await expect(service.runInTransaction('Failing Tx', 'document', () => {
      service.execute(tx1);
      service.execute(tx2);
      throw new Error('boom');
    })).rejects.toThrow('boom');

    expect(log).toEqual(['destroy-2', 'undo-1', 'destroy-1']);
    expect(service.undoStack().length).toBe(1);
  });

  it('should guard against re-entrancy and restore command if undo/redo throws', async () => {
    let resolveUndo!: () => void;
    const asyncCmd = createStubCommand('Async', {
      undo: () => new Promise<void>((resolve) => {
        resolveUndo = resolve;
      }),
    });

    service.execute(asyncCmd);
    const undoPromise = service.undo();
    expect(service.isOperating()).toBe(true);

    // Ignored while operating.
    service.execute(createStubCommand('Ignored'));
    await service.undo();
    await service.redo();
    expect(service.undoStack().length).toBe(0);

    resolveUndo();
    await undoPromise;
    expect(service.isOperating()).toBe(false);
    expect(service.redoStack().length).toBe(1);

    const failingCmd = createStubCommand('Fail', {
      undo: () => {
        throw new Error('undo failed');
      },
      redo: () => {
        throw new Error('redo failed');
      },
    });
    service.execute(failingCmd);
    await expect(service.undo()).rejects.toThrow('undo failed');
    expect(service.undoStack().at(-1)).toBe(failingCmd);
    expect(service.isOperating()).toBe(false);
  });

  it('should mark explicit saved state unreachable when redo branch containing it is cleared', async () => {
    const destroyed: string[] = [];
    const cmdA = createStubCommand('A', {
      destroy: () => {
        destroyed.push('A');
      },
    });
    const cmdB = createStubCommand('B');

    service.execute(cmdA);
    service.markSaved();
    await service.undo();
    expect(service.isDirty()).toBe(true);

    service.execute(cmdB);
    expect(destroyed).toEqual(['A']);
    await service.undo();
    expect(service.isDirty()).toBe(true);
  });
});
