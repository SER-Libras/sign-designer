import { Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';

@Injectable({
  providedIn: 'root'
})
export class UndoService {

  constructor(private titleService: Title) { }

  private undoStack: Action[][] = [];
  private redoStack: Action[][] = [];
  private dirty: boolean = false;
  private actionsSinceSave: number = 0;

  public push(action: Action[]): void {
    if (action.length > 0) {
      this.undoStack.push(action);
      this.redoStack = [];
      this.markDirty();
      this.actionsSinceSave++;
    }
  }

  public undo(): Action[] | undefined {
    const action = this.undoStack.pop();
    if (action) {
      this.redoStack.push(action);

      this.actionsSinceSave--;
      if (this.actionsSinceSave === 0) {
        this.markNotDirty();
      } else {
        this.markDirty();
      }
    }

    return action;
  }

  public redo(): Action[] | undefined {
    const action = this.redoStack.pop();
    if (action) {
      this.undoStack.push(action);

      this.actionsSinceSave++;
      if (this.actionsSinceSave === 0) {
        this.markNotDirty();
      } else {
        this.markDirty();
      }
    }

    return action;
  }

  public clearStack(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public isDirty(): boolean {
    return this.dirty;
  }

  private markDirty(): void {
    if (!this.dirty) {
      // Replace all trailing asterisks by a single asterisk or put a single asterisk if there are none.
      this.titleService.setTitle(this.titleService.getTitle().replace(/\**$/, '*'));

      this.dirty = true;
    }
  }

  public markNotDirty(): void {
    if (this.dirty) {
      // Remove all trailing asterisks.
      this.titleService.setTitle(this.titleService.getTitle().replace(/\*+$/, ''));
      
      this.dirty = false;
      this.actionsSinceSave = 0;
    }
  }
}

export interface MoveAction {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface ChangeAngleAction {
  oldAngle: number;
  newAngle: number;
}

export interface FlipAction {
  newFlip: boolean;
}

export interface LockAction {
  newLock: boolean;
}

export interface AddAttachAction {
  attachId: number;
}

export interface RemoveAttachAction {
  attachId: number;
}

export interface DeleteAction {
  replacedBy: number;
}

export interface AddAction {
  replaces: number;
}

export interface Action {
  index: number;
  type: 'move' | 'changeAngle' | 'flip' | 'lock' | 'delete' | 'add' | 'addAttach' | 'removeAttach';
  data: MoveAction | ChangeAngleAction | FlipAction | LockAction | AddAttachAction | RemoveAttachAction | DeleteAction | AddAction;
}