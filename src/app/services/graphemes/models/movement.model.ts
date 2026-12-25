import { Grapheme, SelectionBoundingBox } from './grapheme.model';
import { GraphemesService } from '../graphemes.service';
import type movementSpecType from '../../../../assets/params/movement/spec.json';

export class MovementGrapheme extends Grapheme {
    private movementSpec: typeof movementSpecType;
    private graphemesService: GraphemesService;
    
    constructor(id: number, x: number, y: number, graphemesService: GraphemesService, rotation: number = 0, flipped: boolean = false, round: boolean = true, deleted: boolean = false, locked: boolean = false) {
        super(
            'movement',
            `Movimento ${id}`,
            deleted,
            id,
            '',
            {'top': '0', 'left': '0'},
            locked,
            round ? Math.round(x) : x,
            round ? Math.round(y) : y,
            0,
            0,
            {'top': '0', 'left': '0', 'width': '0'},
            {'width': '0', 'height': '0', 'top': '0', 'left': '0', 'transform-origin': '0', 'transform': ''}
        )

        this.movementSpec = graphemesService.getMovementSpec();
        const movementRules = graphemesService.getConfig().graphemeRules.movement;

        this.rotatable = !movementRules.nonRotatable.includes(this.id);
        this.flippable = !movementRules.nonFlippable.includes(this.id);

        const offset = this.getCenterOffset();

        this.rotation = rotation;

        this.styleData = {
            'top': 0,
            'left': 0,
            'flipped': flipped
        }

        this.style = {
            'top': `0px`,
            'left': `0px`,
            'transform': `rotation(${rotation}deg) scale(1) scaleX(${flipped ? -1 : 1})`,
            'transform-origin': `${offset.x}px ${offset.y}px`,
        }

        this.src = `assets/params/movement/${this.idNumberToKey(id)}.svg`;

        this.offsetX = offset.x;
        this.offsetY = offset.y;

        this.selectionBoundingBox = this.createSelectionBoundingBox();

        this.graphemesService = graphemesService;
    }

    getCenterOffset(): {'x': number, 'y': number} {
        const key = this.idNumberToKey(this.id);

        return {
            "x": -this.movementSpec[key as keyof typeof this.movementSpec]["max"]["left"],
            "y": -this.movementSpec[key as keyof typeof this.movementSpec]["max"]["top"]
        }
    }

    getMaxFootprint(): { 'left': number; 'right': number; 'top': number; 'bottom': number; } {
        return this.movementSpec[this.idNumberToKey(this.id) as keyof typeof movementSpecType]["max"];
    }

    getMinFootprint(): { 'left': number; 'right': number; 'top': number; 'bottom': number; } {
        return this.movementSpec[this.idNumberToKey(this.id) as keyof typeof movementSpecType]["min"];
    }

    toolbarItems(): number {
        if (this.locked) {
            return 1;
        } else {
            return 3 + Number(this.rotatable) + Number(this.flippable);
        }
    }

    // Rotates the grapheme to an angle, returns the residue from rounding.
    public setRotation(angle: number, round: boolean = true, clamp: boolean = true): number {
        if (clamp) {
            angle = (angle + 360) % 360;
        }

        this.rotation = round ? Math.round(angle) : angle;

        return this.rotation - Math.round(this.rotation);
    }

    // Rotates the grapheme relative to its current rotation, returns the residue from rounding.
    public rotateBy(dAngle: number, round: boolean = true, clamp: boolean = true): number {
        return this.setRotation(this.rotation + dAngle, round, clamp);
    }

    public setFlipped(flipped: boolean) {
        this.styleData.flipped = flipped;
    }

    public toggleFlipped() {
        this.styleData.flipped = !this.styleData.flipped;
        if (this.rotatable) {
            // Mirroring a rotated grapheme across the screen's vertical axis:
            // F_x * (R(θ) * F_x^f) = R(-θ) * F_x^(1-f)
            this.setRotation(((-this.rotation % 360) + 360) % 360, false);
        }
    }

    private createSelectionBoundingBox(): SelectionBoundingBox {
        const offset = this.getCenterOffset();
        const footprint = this.getMaxFootprint();
        const width = footprint.right - footprint.left;
        const height = footprint.bottom - footprint.top;

        return {
            'width': `${width}px`,
            'height': `${height}px`,
            'top': '0',
            'left': '0',
            'transform-origin': `${offset.x}px ${offset.y}px`,
            'transform': ''
        }
    }
}
