import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { CompoundUndoCommand, UndoRedoService } from './undo-redo';
import { type UndoCommand } from './undo-state.interface';

class MockCommand implements UndoCommand {
  public readonly category = 'document' as const;
  public undoCalls = 0;
  public redoCalls = 0;
  public destroyCalls = 0;

  constructor(public readonly description: string) {
  }

  public undo(): void {
    this.undoCalls++;
  }

  public redo(): void {
    this.redoCalls++;
  }

  public destroy(): void {
    this.destroyCalls++;
  }
}

describe('UndoRedoService', () => {
  let service: UndoRedoService;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    title = TestBed.inject(Title);
    title.setTitle('[PH] SerLibrasSignDesigner');
    service = TestBed.inject(UndoRedoService);
  });

  it('should track branch-aware dirty state and update document title', async () => {
    expect(service.isDirty()).toBe(false);
    expect(title.getTitle()).toBe('[PH] SerLibrasSignDesigner');

    const cmd1 = new MockCommand('Ação 1');
    const cmd2 = new MockCommand('Ação 2');
    service.execute(cmd1);
    TestBed.tick();
    expect(service.isDirty()).toBe(true);
    expect(title.getTitle()).toBe('[PH] SerLibrasSignDesigner*');

    service.markSaved();
    TestBed.tick();
    expect(service.isDirty()).toBe(false);
    expect(title.getTitle()).toBe('[PH] SerLibrasSignDesigner');

    // Undo past the save point, then diverge with a new command: dirty must remain true.
    await service.undo();
    TestBed.tick();
    expect(service.isDirty()).toBe(true);

    service.execute(cmd2);
    TestBed.tick();
    expect(service.isDirty()).toBe(true);
    expect(cmd1.destroyCalls).toBe(1);
  });

  it('should revert and reapply compound transactions in proper order', async () => {
    const order: string[] = [];
    const cmdA: UndoCommand = {
      description: 'A',
      category: 'document',
      undo: () => {
        order.push('undoA');
      },
      redo: () => {
        order.push('redoA');
      },
    };
    const cmdB: UndoCommand = {
      description: 'B',
      category: 'document',
      undo: () => {
        order.push('undoB');
      },
      redo: () => {
        order.push('redoB');
      },
    };

    const compound = new CompoundUndoCommand('Batch', 'document', [cmdA, cmdB]);
    service.execute(compound);

    await service.undo();
    expect(order).toEqual(['undoB', 'undoA']);

    await service.redo();
    expect(order).toEqual(['undoB', 'undoA', 'redoA', 'redoB']);
  });
});
