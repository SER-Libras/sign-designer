import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, Service, inject } from '@angular/core';

export type ShortcutAction =
  | 'undo' |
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

export type ShortcutCallback = (event: KeyboardEvent) => void;

interface ShortcutDefinition {
  readonly description: string,
  combo: string[],
  callbacks: ShortcutCallback[],
}

/**
 * Zero-dependency, SSR-safe keyboard shortcut registry driven by native `KeyboardEvent`s.
 * Supports dynamic combo customization for future keybinding settings.
 */
@Service()
export class ShortcutsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly shortcuts: Record<ShortcutAction, ShortcutDefinition> = {
    undo: {
      description: 'Desfazer',
      combo: ['ctrl+z', 'command+z'],
      callbacks: [],
    },
    redo: {
      description: 'Refazer',
      combo: ['ctrl+y', 'command+y', 'ctrl+shift+z', 'command+shift+z'],
      callbacks: [],
    },
    selectAll: {
      description: 'Selecionar tudo',
      combo: ['ctrl+a', 'command+a', 'a'],
      callbacks: [],
    },
    deselectAll: {
      description: 'Desselecionar tudo',
      combo: ['ctrl+shift+a', 'command+shift+a'],
      callbacks: [],
    },
    invertSelection: {
      description: 'Inverter seleção',
      combo: ['ctrl+i', 'command+i'],
      callbacks: [],
    },
    add: {
      description: 'Adicionar grafema',
      combo: ['shift+a'],
      callbacks: [],
    },
    duplicate: {
      description: 'Duplicar seleção',
      combo: ['ctrl+d', 'command+d', 'shift+d'],
      callbacks: [],
    },
    delete: {
      description: 'Excluir seleção',
      combo: ['delete'],
      callbacks: [],
    },
    move: {
      description: 'Mover',
      combo: ['g', 'm'],
      callbacks: [],
    },
    constrainX: {
      description: 'Limitar movimento ao eixo X',
      combo: ['x'],
      callbacks: [],
    },
    constrainY: {
      description: 'Limitar movimento ao eixo Y',
      combo: ['y'],
      callbacks: [],
    },
    rotate: {
      description: 'Rotacionar',
      combo: ['r'],
      callbacks: [],
    },
    flip: {
      description: 'Virar',
      combo: ['f'],
      callbacks: [],
    },
    lock: {
      description: 'Bloquear/Desbloquear seleção',
      combo: ['l'],
      callbacks: [],
    },
    zoomIn: {
      description: 'Aumentar zoom',
      combo: ['ctrl+=', 'command+=', 'ctrl+num_add', 'command+num_add'],
      callbacks: [],
    },
    zoomOut: {
      description: 'Diminuir zoom',
      combo: ['ctrl+-', 'command+-', 'ctrl+num_subtract', 'command+num_subtract'],
      callbacks: [],
    },
    lookAtGrapheme: {
      description: 'Centralizar em grafema',
      combo: ['num_decimal'],
      callbacks: [],
    },
    cancel: {
      description: 'Cancelar ação atual',
      combo: ['esc'],
      callbacks: [],
    },
    apply: {
      description: 'Aplicar ação atual',
      combo: ['enter'],
      callbacks: [],
    },
    export: {
      description: 'Exportar',
      combo: ['ctrl+e', 'command+e'],
      callbacks: [],
    },
  };

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const listener = (event: KeyboardEvent): void => this.handleKeydown(event);
      window.addEventListener('keydown', listener);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('keydown', listener);
      });
    }
  }

  /**
   * Registers a callback for the given shortcut action.
   *
   * @param action Target shortcut action.
   * @param callback Callback invoked when a matching key combo fires.
   * @returns `true` if registered, `false` if already present.
   */
  public register(action: ShortcutAction, callback: ShortcutCallback): boolean {
    const entry = this.shortcuts[action];
    if (entry.callbacks.includes(callback)) {
      return false;
    }

    entry.callbacks.push(callback);
    return true;
  }

  /**
   * Unregisters a previously registered callback for the given action.
   *
   * @param action Target shortcut action.
   * @param callback Callback to remove.
   * @returns `true` if removed, `false` if not found.
   */
  public unregister(action: ShortcutAction, callback: ShortcutCallback): boolean {
    const entry = this.shortcuts[action];
    const index = entry.callbacks.indexOf(callback);
    if (index === -1) {
      return false;
    }

    entry.callbacks.splice(index, 1);
    return true;
  }

  /**
   * Adds an extra key combination string to an action.
   *
   * @param action Target shortcut action.
   * @param combo Key combo string (for example, `'ctrl+s'`).
   * @returns `true` if added, `false` if already present.
   */
  public addCombo(action: ShortcutAction, combo: string): boolean {
    const normalized = combo.toLowerCase();
    const entry = this.shortcuts[action];
    if (entry.combo.includes(normalized)) {
      return false;
    }

    entry.combo.push(normalized);
    return true;
  }

  /**
   * Removes a key combination string from an action.
   *
   * @param action Target shortcut action.
   * @param combo Key combo string to remove.
   * @returns `true` if removed, `false` if not present.
   */
  public removeCombo(action: ShortcutAction, combo: string): boolean {
    const normalized = combo.toLowerCase();
    const entry = this.shortcuts[action];
    const index = entry.combo.indexOf(normalized);
    if (index === -1) {
      return false;
    }

    entry.combo.splice(index, 1);
    return true;
  }

  /**
   * Returns the localized description for a shortcut action.
   *
   * @param action Target shortcut action.
   * @returns Description string in Portuguese.
   */
  public getDescription(action: ShortcutAction): string {
    return this.shortcuts[action].description;
  }

  /**
   * Returns the registered key combinations for a shortcut action.
   *
   * @param action Target shortcut action.
   * @returns Array of key combo strings.
   */
  public getCombo(action: ShortcutAction): readonly string[] {
    return this.shortcuts[action].combo;
  }

  /**
   * Dispatches a keyboard event against all registered actions (public for unit testing).
   *
   * @param event Keyboard event to evaluate.
   */
  public handleKeydown(event: KeyboardEvent): void {
    if (this.shouldIgnoreTarget(event.target)) {
      return;
    }

    const actions = Object.keys(this.shortcuts) as ShortcutAction[];
    for (const action of actions) {
      const entry = this.shortcuts[action];
      if (entry.callbacks.length === 0) {
        continue;
      }

      if (entry.combo.some((combo) => this.matchesCombo(event, combo))) {
        for (const callback of [...entry.callbacks]) {
          callback(event);
        }
      }
    }
  }

  private shouldIgnoreTarget(target: EventTarget | null): boolean {
    if (!target || !(target instanceof HTMLElement)) {
      return false;
    }

    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private matchesCombo(event: KeyboardEvent, combo: string): boolean {
    const parts = combo.toLowerCase().split('+');
    let needCtrl = false;
    let needMeta = false;
    let needShift = false;
    let needAlt = false;
    let targetKey = '';

    for (const part of parts) {
      if (part === 'ctrl') {
        needCtrl = true;
      } else if (part === 'command' || part === 'meta') {
        needMeta = true;
      } else if (part === 'shift') {
        needShift = true;
      } else if (part === 'alt') {
        needAlt = true;
      } else {
        targetKey = part;
      }
    }

    if (
      event.ctrlKey !== needCtrl ||
      event.metaKey !== needMeta ||
      event.shiftKey !== needShift ||
      event.altKey !== needAlt
    ) {
      return false;
    }

    const eventKey = event.key.toLowerCase();
    const eventCode = event.code.toLowerCase();

    switch (targetKey) {
      case 'esc':
        return eventKey === 'escape';
      case 'num_add':
        return eventCode === 'numpadadd';
      case 'num_subtract':
        return eventCode === 'numpadsubtract';
      case 'num_decimal':
        return eventCode === 'numpaddecimal';
      default:
        return eventKey === targetKey;
    }
  }
}
