import { Grapheme, SelectionBoundingBox } from './grapheme.model';
import { GraphemesService } from '../graphemes.service';
import type locationSpecType from '../../../../data/paramSpecs/location.json';

export class LocationGrapheme extends Grapheme {
    private locationSpec: typeof locationSpecType;
    private graphemesService: GraphemesService;

    constructor(id: number, x: number, y: number, graphemesService: GraphemesService, round: boolean = true, deleted: boolean = false, locked: boolean = false) {
        super(
            'location',
            `Locação ${id}`,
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
        );
        
        this.locationSpec = graphemesService.getLocationSpec();

        this.rotatable = false;
        
        if (this.id >= 2 && this.id <= 5) {
            this.flippable = true;
        } else {
            this.flippable = false;
        }

        const offset = this.getCenterOffset();
        
        this.rotation = 0;
        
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

        this.src = `/params/location/${this.idNumberToKey(id)}.svg`;

        this.offsetX = offset.x;
        this.offsetY = offset.y;

        this.selectionBoundingBox = this.createSelectionBoundingBox();

        this.graphemesService = graphemesService;
    }

    getCenterOffset(): {'x': number, 'y': number} {
        const key = this.idNumberToKey(this.id);
        
        return {
            "x": -this.locationSpec[key as keyof typeof this.locationSpec]["max"]["left"],
            "y": -this.locationSpec[key as keyof typeof this.locationSpec]["max"]["top"]
        }
    }

    getMaxFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        return this.locationSpec[this.idNumberToKey(this.id) as keyof typeof locationSpecType]["max"];
    }

    getMinFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        return this.locationSpec[this.idNumberToKey(this.id) as keyof typeof locationSpecType]["min"];
    }

    toolbarItems(): number {
        if (this.locked) {
            return 1;
        } else {
            return 3 + Number(this.flippable);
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