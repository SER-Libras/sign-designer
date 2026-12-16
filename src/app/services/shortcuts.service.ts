import { Injectable } from '@angular/core';
import hotkeys from 'hotkeys-js';

@Injectable({
  providedIn: 'root'
})
export class ShortcutsService {
  constructor() {
    hotkeys.filter = (event) => {
      // Ignore shortcuts inside inputs, textareas, and contenteditables
      const tag = (event.target as HTMLElement).tagName;
      return !(tag === 'INPUT' || tag === 'TEXTAREA' || (event.target as HTMLElement).isContentEditable);
    };
  }
  
  private shortcuts: {
    [key in action]: {
      description: string,
      combo: string[],
      callbacks: ((event: KeyboardEvent) => void)[]
    }
  } = {
    undo: {
      description: 'Desfazer',
      combo: ['ctrl+z', 'command+z'],
      callbacks: []
    },
    redo: {
      description: 'Refazer',
      combo: ['ctrl+y', 'command+y', 'ctrl+shift+z', 'command+shift+z'],
      callbacks: []
    },
    selectAll: {
      description: 'Selecionar tudo',
      combo: ['ctrl+a', 'command+a', 'a'],
      callbacks: []
    },
    deselectAll: {
      description: 'Desselecionar tudo',
      combo: ['ctrl+shift+a', 'command+shift+a'],
      callbacks: []
    },
    invertSelection: {
      description: 'Inverter seleção',
      combo: ['ctrl+i', 'command+i'],
      callbacks: []
    },
    add : {
      description: 'Adicionar grafema',
      combo: ['shift+a'],
      callbacks: []
    },
    duplicate: {
      description: 'Duplicar seleção',
      combo: ['ctrl+d', 'command+d', 'shift+d'],
      callbacks: []
    },
    delete: {
      description: 'Excluir seleção',
      combo: ['delete'],
      callbacks: []
    },
    move: {
      description: 'Mover',
      combo: ['g', 'm'],
      callbacks: []
    },
    constrainX: {
      description: 'Limitar movimento ao eixo X',
      combo: ['x'],
      callbacks: []
    },
    constrainY: {
      description: 'Limitar movimento ao eixo Y',
      combo: ['y'],
      callbacks: []
    },
    rotate: {
      description: 'Rotacionar',
      combo: ['r'],
      callbacks: []
    },
    flip: {
      description: 'Virar',
      combo: ['f'],
      callbacks: []
    },
    lock: {
      description: 'Bloquear/Desbloquear seleção',
      combo: ['l'],
      callbacks: []
    },
    zoomIn: {
      description: 'Aumentar zoom',
      combo: ['ctrl+=', 'command+=', 'ctrl+num_add', 'command+num_add'],
      callbacks: []
    },
    zoomOut: {
      description: 'Diminuir zoom',
      combo: ['ctrl+-', 'command+-', 'ctrl+num_subtract', 'command+num_subtract'],
      callbacks: []
    },
    lookAtGrapheme: {
      description: 'Centralizar em grafema',
      combo: ['num_decimal'],
      callbacks: []
    },
    cancel: {
      description: 'Cancelar ação atual',
      combo: ['esc'],
      callbacks: []
    },
    apply: {
      description: 'Aplicar ação atual',
      combo: ['enter'],
      callbacks: []
    },

    export: {
      description: 'Exportar',
      combo: ['ctrl+e', 'command+e'],
      callbacks: []
    }
  };

  public register(action: action, callback: (event: KeyboardEvent) => void): boolean {
    const index = this.shortcuts[action].callbacks.indexOf(callback);
    if (index > -1) {
      return false; // Callback already registered
    }
    
    // Unbind the old binding so that the callbacks aren't registered multiple times, which would cause them to be
    // called multiple times in a single shortcut activation.
    hotkeys.unbind(this.shortcuts[action].combo.join(','));
    
    this.shortcuts[action].callbacks.push(callback);
    
    hotkeys(this.shortcuts[action].combo.join(','), (event) => {
      this.shortcuts[action].callbacks.forEach((cb: (event: KeyboardEvent) => void) => {
        cb(event);
      });
    });

    return true;
  }

  public unregister(action: action, callback: (event: KeyboardEvent) => void): boolean {
    const index = this.shortcuts[action].callbacks.indexOf(callback);
    
    if (index > -1) {
      this.shortcuts[action].callbacks.splice(index, 1);
      
      if (this.shortcuts[action].callbacks.length === 0) {
        hotkeys.unbind(this.shortcuts[action].combo.join(','));
      }
      
      return true;
    }
    
    return false;
  }

  public addCombo(action: action, combo: string): boolean {
    if (!this.shortcuts[action].combo.includes(combo)) {
      hotkeys.unbind(this.shortcuts[action].combo.join(','));
      
      this.shortcuts[action].combo.push(combo);
      
      hotkeys(this.shortcuts[action].combo.join(','), (event) => {
        this.shortcuts[action].callbacks.forEach(cb => cb(event));
      });

      return true;
    }

    return false;
  }

  public removeCombo(action: action, combo: string): boolean {
    const index = this.shortcuts[action].combo.indexOf(combo);
    
    if (index > -1) {
      hotkeys.unbind(this.shortcuts[action].combo.join(','));
      
      this.shortcuts[action].combo.splice(index, 1);
  
      if (this.shortcuts[action].callbacks.length > 0) {
        hotkeys(this.shortcuts[action].combo.join(','), (event) => {
          this.shortcuts[action].callbacks.forEach(cb => cb(event));
        });
      }

      return true;
    }

    return false;
  }

  public getDescription(action: action): string {
    return this.shortcuts[action].description;
  }

  public getCombo(action: action): string[] {
    return this.shortcuts[action].combo;
  }

  public getRegisteredCallbacks(action: action): ((event: KeyboardEvent) => void)[] {
    return this.shortcuts[action].callbacks;
  }
}

export type action = 'undo' |
                     'redo' |
                     'selectAll' |
                     'deselectAll' |
                     'invertSelection' |
                     'add' |
                     'duplicate' |
                     'delete' |
                     'move' |
                     'constrainX' |
                     'constrainY' |
                     'rotate' |
                     'flip' |
                     'lock' |
                     'zoomIn' |
                     'zoomOut' |
                     'lookAtGrapheme' |
                     'cancel' |
                     'apply' |
                     'export';
