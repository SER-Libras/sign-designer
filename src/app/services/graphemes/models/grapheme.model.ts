export abstract class Grapheme {
    public type: 'handconf' | 'location' | 'head' | 'movement' | 'plane';
    public name: string;
    public deleted: boolean;
    public id: number;
    public src: string;
    public rotatable: boolean;
    public flippable: boolean;
    public center: Center;
    public locked: boolean;
    public x: number;
    public y: number;
    public rotation: number;
    public attachs: Attach[];
    public offsetX: number;
    public offsetY: number;
    public style: GraphemeStyle;
    public styleData: GraphemeStyleData;
    public toolbar: GraphemeToolbar;
    public selectionBoundingBox: SelectionBoundingBox;
    
    public abstract getMaxFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number};
    public abstract getMinFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number};
    public abstract toolbarItems(): number;
    
    protected abstract getCenterOffset(): {'x': number, 'y': number};

    constructor(type: 'handconf' | 'location' | 'head' | 'movement' | 'plane', name: string, deleted: boolean, id: number, src: string, center: Center, locked: boolean, x: number, y: number, offsetX: number, offsetY: number, toolbar: GraphemeToolbar, selectionBoundingBox: SelectionBoundingBox) {
        this.type = type;
        this.name = name;
        this.deleted = deleted;
        this.id = id;
        this.src = src;
        this.rotatable = false;
        this.flippable = false;
        this.center = center;
        this.locked = locked;
        this.x = x;
        this.y = y;
        this.rotation = 0;
        this.attachs = [];
        this.offsetX = offsetX;
        this.offsetY = offsetY;
        this.toolbar = toolbar;
        this.selectionBoundingBox = selectionBoundingBox;
        this.style = {'top': '0', 'left': '0', 'transform-origin': ''};
        this.styleData = {'top': 0, 'left': 0};
    }

    // Move the grapheme to a new position, returns the residue from rounding.
    public moveTo(x: number, y: number, round: boolean = true): {x: number, y: number} {
        this.x = round ? Math.round(x) : x;
        this.y = round ? Math.round(y) : y;
        
        return {
            x: x - Math.round(this.x),
            y: y - Math.round(this.y)
        };
    }

    // Move the grapheme relative to its current position, returns the residue from rounding.
    public moveRelative(dx: number, dy: number, round: boolean = true): {x: number, y: number} {
        const newX = this.x + (round ? Math.round(dx) : dx);
        const newY = this.y + (round ? Math.round(dy) : dy);
        
        return this.moveTo(newX, newY, round);
    }
    
    public setLocked(locked: boolean): boolean {
        return this.locked = locked;
    }

    public toggleLocked(): boolean {
        return this.locked = !this.locked;
    }

    public idNumberToKey(index: number): string {
        return `${String(index).padStart(2, '0')}`
    }
}

interface Center {
    'top': string,
    'left': string
  }

interface GraphemeToolbar {
    'top': string,
    'left': string,
    'width': string
}


interface GraphemeStyleData {
    'top': number,
    'left': number,
    'flipped'? : boolean
}

export interface GraphemeStyle {
    'top': string,
    'left': string,
    'transform-origin': string
    'transform'?: string,
}

export interface SelectionBoundingBox {
    'width': string,
    'height': string,
    'top': string,
    'left': string,
    'transform-origin': string,
    'transform': string
}

export interface Attach {
    id: number;
    src: string;
    offsetX: number;
    offsetY: number;
    style: GraphemeStyle;
}