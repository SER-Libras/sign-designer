import { Grapheme, SelectionBoundingBox } from "./grapheme.model";
import { GraphemesService } from "../graphemes.service";
import type planeSpecType from '../../../../data/paramSpecs/plane.json';

export class PlaneGrapheme extends Grapheme {
    private planeSpec: typeof planeSpecType;
    private graphemesService: GraphemesService;

    constructor(x: number, y: number, graphemesService: GraphemesService, rotation: number, round: boolean = true, deleted: boolean = false, locked: boolean = false) {
        super(
            'plane',
            'Plano',
            deleted,
            -1,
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

        this.planeSpec = graphemesService.getPlaneSpec();

        this.rotatable = true;
        this.flippable = false;

        const offset = this.getCenterOffset();

        this.rotation = round ? Math.round(rotation) : rotation;

        this.styleData = {
            'top': 0,
            'left': 0,
        }

        this.style = {
            'top': `0px`,
            'left': `0px`,
            'transform': `scale(1)`,
            'transform-origin': `${offset.x}px ${offset.y}px`,
        }

        this.src = `/params/planeCompiled.svg`;

        this.offsetX = offset.x;
        this.offsetY = offset.y;

        this.selectionBoundingBox = this.createSelectionBoundingBox();

        this.graphemesService = graphemesService;
    }

    getCenterOffset(): {'x': number, 'y': number} {
        return {
            "x": -this.planeSpec["max"]["left"],
            "y": -this.planeSpec["max"]["top"]
        }
    }

    getMaxFootprint(): { "left": number; "right": number; "top": number; "bottom": number; } {
        return this.planeSpec["max"];
    }

    getMinFootprint(): { "left": number; "right": number; "top": number; "bottom": number; } {
        return this.planeSpec["min"];
    }

    toolbarItems(): number {
        if (this.locked) {
            return 1;
        } else {
            return 4;
        }
    }

    // Rotates the grapheme to an angle, returns the residue from rounding.
    public setRotation(angle: number, round: boolean = true, clamp: boolean = true): number {
        if (clamp) {
            angle = angle % 360;
        }

        this.rotation = round ? Math.round(angle) : angle;

        return this.rotation - Math.round(this.rotation);
    }

    // Rotates the grapheme relative to its current rotation, returns the residue from rounding.
    public rotateBy(dAngle: number, round: boolean = true, clamp: boolean = true): number {
        return this.setRotation(this.rotation + dAngle, round, clamp);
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