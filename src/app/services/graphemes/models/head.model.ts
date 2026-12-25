import { Grapheme, SelectionBoundingBox, Attach } from './grapheme.model';
import { GraphemesService } from '../graphemes.service';
import type headSpecType from '../../../../assets/params/head/spec.json';
import type attachSpecType from '../../../../assets/params/attach/spec.json';

export class HeadGrapheme extends Grapheme {    
    private headSpec: typeof headSpecType;
    private attachSpec: typeof attachSpecType;
    private graphemesService: GraphemesService;

    constructor(x: number, y: number, graphemesService: GraphemesService, round: boolean = true, deleted: boolean = false, locked: boolean = false) {
        super(
            'head',
            'Cabeça',
            deleted,
            -1,
            'assets/params/head/head.svg',
            {'top': '0', 'left': '0'},
            locked,
            round ? Math.round(x) : x,
            round ? Math.round(y) : y,
            0,
            0,
            {'top': '0', 'left': '0', 'width': '0'},
            {'width': '0', 'height': '0', 'top': '0', 'left': '0', 'transform-origin': '0', 'transform': ''}
        )

        this.headSpec = graphemesService.getHeadSpec();
        this.attachSpec = graphemesService.getAttachSpec();

        this.rotatable = false;
        this.flippable = false;

        this.rotation = 0;

        const offset = this.getCenterOffset();

        this.styleData = {
            'top': 0,
            'left': 0,
        }

        this.style = {
            'top': `0px`,
            'left': `0px`,
            'transform-origin': `${offset.x}px ${offset.y}px`
        }

        this.offsetX = offset.x;
        this.offsetY = offset.y;

        this.selectionBoundingBox = this.createSelectionBoundingBox();

        this.graphemesService = graphemesService;

        this.attachs = [];
    }

    public addAttach(id: number): boolean {
        // Attachs should be unique since they would be rendered exactly on top of each other
        for (let i = 0; i < this.attachs.length; i++) {
            if (this.attachs[i].id === id) {
                return false;
            }
        }
        
        this.attachs.push(this.createAttach(id));
        return true;
    }

    public removeAttach(id: number): boolean {
        for (let i = 0; i < this.attachs.length; i++) {
            if (this.attachs[i].id === id) {
                this.attachs.splice(i, 1);
                return true;
            }
        }
        
        return false;
    }

    getCenterOffset(): {'x': number, 'y': number} {        
        return {
            "x": -this.headSpec["max"]["left"],
            "y": -this.headSpec["max"]["top"]
        }
    }

    private getAttachCenterOffset(id: number): {'x': number, 'y': number} {
        const key = this.idNumberToKey(id);
        const attach = this.attachSpec[key as keyof typeof attachSpecType];

        return {
            "x": -attach["max"]["left"],
            "y": -attach["max"]["top"]
        }
    }

    getMaxFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        return this.headSpec["max"];
    }

    getMinFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        return this.headSpec["min"];
    }

    /**
     * Automatically computes the AABB union of the head's max footprint and all attached items' max footprints.
     */
    public getEffectiveMaxFootprint(): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        const headMax = this.getMaxFootprint();
        let left = headMax.left;
        let right = headMax.right;
        let top = headMax.top;
        let bottom = headMax.bottom;

        for (const attach of this.attachs) {
            const attachMax = this.getAttachMaxFootprint(attach.id);
            left = Math.min(left, attachMax.left);
            right = Math.max(right, attachMax.right);
            top = Math.min(top, attachMax.top);
            bottom = Math.max(bottom, attachMax.bottom);
        }

        return { left, right, top, bottom };
    }

    toolbarItems(): number {
        if (this.locked) {
            return 1;
        } else {
            return 4;
        }
    }

    public getAttachMaxFootprint(id: number): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        const key = this.idNumberToKey(id);
        return this.attachSpec[key as keyof typeof attachSpecType]["max"];
    }

    public getAttachMinFootprint(id: number): {'left': number, 'right': number, 'top': number, 'bottom': number} {
        const key = this.idNumberToKey(id);
        return this.attachSpec[key as keyof typeof attachSpecType]["min"];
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

    private createAttach(id: number): Attach {
        const key = this.idNumberToKey(id);
        const offset = this.getAttachCenterOffset(id);

        return {
            id: id,
            src: `assets/params/attach/${key}.svg`,
            offsetX: offset.x,
            offsetY: offset.y,
            style: {
                'top': '0',
                'left': '0',
                'transform-origin': `${offset.x}px ${offset.y}px`
            }
        }
    }
}
