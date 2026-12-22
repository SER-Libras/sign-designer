import { Injectable } from '@angular/core';
import handconfSpec from '../../../data/paramSpecs/handconf.json';
import locationSpec from '../../../data/paramSpecs/location.json';
import movementSpec from '../../../data/paramSpecs/movement.json';
import attachSpec from '../../../data/paramSpecs/attach.json';
import headSpec from '../../../data/paramSpecs/head.json';
import planeSpec from '../../../data/paramSpecs/plane.json';
import { Grapheme } from './models/grapheme.model';
import { HandconfGrapheme } from './models/handconf.model';
import { LocationGrapheme } from './models/location.model';
import { HeadGrapheme } from './models/head.model';
import { MovementGrapheme } from './models/movement.model';
import { PlaneGrapheme } from './models/plane.model';

@Injectable({
  providedIn: 'root'
})
export class GraphemesService {
  public handconfStreams = new Array(Object.keys(handconfSpec).length + 1);
  public locationStreams = new Array(Object.keys(locationSpec).length + 1);
  public movementStreams = new Array(Object.keys(movementSpec).length + 1);
  public planeStreams = new Array(1);
  public attachStreams = new Array(Object.keys(attachSpec).length + 1);
  public headStreams = new Array(1);

  constructor() { }

  public getHandconfSpec() {
    return handconfSpec;
  }

  public getLocationSpec() {
    return locationSpec;
  }

  public getHeadSpec() {
    return headSpec;
  }

  public getAttachSpec() {
    return attachSpec;
  }

  public getMovementSpec() {
    return movementSpec;
  }

  public getPlaneSpec() {
    return planeSpec;
  }

  public graphemes: Grapheme[] = [];

  public addHandconfGrapheme(id: number, x: number = 0, y: number = 0, rotation: number = 0, flipped: boolean = false, round: boolean = true) {
    this.graphemes.push(new HandconfGrapheme(id, round ? Math.round(x) :  x, round ? Math.round(y) : y, this, round ? Math.round(rotation) : rotation, flipped));
  }

  public addLocationGrapheme(id: number, x: number = 0, y: number = 0, round: boolean = true) {
    this.graphemes.push(new LocationGrapheme(id, round ? Math.round(x) :  x, round ? Math.round(y) : y, this));
  }

  public addHeadGrapheme(x: number, y: number, round: boolean = true) {
    this.graphemes.push(new HeadGrapheme(x, y, this, round));
  }

  public addMovementGrapheme(id: number, x: number = 0, y: number = 0, rotation: number = 0, flipped: boolean = false, round: boolean = true) {
    this.graphemes.push(new MovementGrapheme(id, x, y, this, rotation, flipped, round));
  }

  public addPlaneGrapheme(x: number = 0, y: number = 0, rotation: number, round: boolean = true) {
    this.graphemes.push(new PlaneGrapheme(x, y, this, rotation, round));
  }

  public deleteGrapheme(index: number) {
    this.graphemes[index].deleted = true;
  }

  public getHandconfGraphemes(): ({id: number, src: string})[] {
    const handconfSpecKeys: string[] = Object.keys(handconfSpec);

    const handconfInfo: {id: number, src: string}[] = handconfSpecKeys.map((key: string) => {
      return {
        id: parseInt(key),
        src: `/params/handconf/${key}.svg`
      }
    });

    return handconfInfo.sort((a, b) => a.id - b.id);
  }
  
  public getAttachs(): ({id: number, src: string})[] {
    const attachSpecKeys: string[] = Object.keys(attachSpec);

    const attachInfo: {id: number, src: string}[] = attachSpecKeys.map((key: string) => {
      return {
        id: parseInt(key),
        src: `/params/precomposed/attach/${key}.svg`
      }
    });

    return attachInfo.sort((a, b) => a.id - b.id);
  }

  public getMovementGraphemes(): ({id: number, src: string})[] {
    const movementSpecKeys: string[] = Object.keys(movementSpec);

    const movementInfo: {id: number, src: string}[] = movementSpecKeys.map((key: string) => {
      return {
        id: parseInt(key),
        src: `/params/movement/${key}.svg`
      }
    });

    movementInfo.sort((a, b) => a.id - b.id);

    movementInfo[0].src = '/params/precomposed/movement/01.svg';
    movementInfo[1].src = '/params/precomposed/movement/02.svg';

    return movementInfo;
  }

  public calculateRotatedGraphemeFootprint(grapheme: Grapheme): { minX: number, minY: number, maxX: number, maxY: number } {
    if (grapheme.rotatable) {
      const angle = grapheme.rotation
      const flipped = grapheme.styleData.flipped;
      const footprint = grapheme.getMaxFootprint();
  
      const effectiveFootprint = {
        minX: (flipped ? -footprint.right : footprint.left),
        minY: footprint.top,
        maxX: (flipped ? -footprint.left : footprint.right),
        maxY: footprint.bottom
      }
  
      const cos = Math.cos(angle * Math.PI / 180);
      const sin = Math.sin(angle * Math.PI / 180);
  
      const vertices = [
        { x: effectiveFootprint.minX * cos - effectiveFootprint.minY * sin, y: effectiveFootprint.minX * sin + effectiveFootprint.minY * cos }, // Top left
        { x: effectiveFootprint.maxX * cos - effectiveFootprint.minY * sin, y: effectiveFootprint.maxX * sin + effectiveFootprint.minY * cos }, // Top right
        { x: effectiveFootprint.minX * cos - effectiveFootprint.maxY * sin, y: effectiveFootprint.minX * sin + effectiveFootprint.maxY * cos }, // Bottom left
        { x: effectiveFootprint.maxX * cos - effectiveFootprint.maxY * sin, y: effectiveFootprint.maxX * sin + effectiveFootprint.maxY * cos }  // Bottom right
      ];
  
      return {
        minX: Math.min(vertices[0].x, vertices[1].x, vertices[2].x, vertices[3].x),
        minY: Math.min(vertices[0].y, vertices[1].y, vertices[2].y, vertices[3].y),
        maxX: Math.max(vertices[0].x, vertices[1].x, vertices[2].x, vertices[3].x),
        maxY: Math.max(vertices[0].y, vertices[1].y, vertices[2].y, vertices[3].y)
      }
    } else {
      const footprint = grapheme.getMaxFootprint();

      return {
        minX: footprint.left,
        minY: footprint.top,
        maxX: footprint.right,
        maxY: footprint.bottom
      }
    }
  }

  public calculateRotatedGraphemeCorners(grapheme: Grapheme): { topLeft: { x: number, y: number }, topRight: { x: number, y: number }, bottomLeft: { x: number, y: number }, bottomRight: { x: number, y: number } } {
    const angle = grapheme instanceof HandconfGrapheme || grapheme instanceof MovementGrapheme ? grapheme.rotation : 0;
    const flipped = grapheme instanceof HandconfGrapheme ? grapheme.styleData.flipped : false;
    const footprint = grapheme.getMaxFootprint();

    const effectiveFootprint = {
      minX: (flipped ? -footprint.right : footprint.left),
      minY: footprint.top,
      maxX: (flipped ? -footprint.left : footprint.right),
      maxY: footprint.bottom
    }

    const cos = Math.cos(angle * Math.PI / 180);
    const sin = Math.sin(angle * Math.PI / 180);

    const vertices = {
      topLeft: { x: grapheme.x + effectiveFootprint.minX * cos - effectiveFootprint.minY * sin, y: grapheme.y + effectiveFootprint.minX * sin + effectiveFootprint.minY * cos },
      topRight: { x: grapheme.x + effectiveFootprint.maxX * cos - effectiveFootprint.minY * sin, y: grapheme.y + effectiveFootprint.maxX * sin + effectiveFootprint.minY * cos },
      bottomLeft: { x: grapheme.x + effectiveFootprint.minX * cos - effectiveFootprint.maxY * sin, y: grapheme.y + effectiveFootprint.minX * sin + effectiveFootprint.maxY * cos },
      bottomRight: { x: grapheme.x + effectiveFootprint.maxX * cos - effectiveFootprint.maxY * sin, y: grapheme.y + effectiveFootprint.maxX * sin + effectiveFootprint.maxY * cos }
    };

    return vertices;
  }

  public calculateRotatedGraphemeFootprintOnCanvas(grapheme: Grapheme): { minX: number, minY: number, maxX: number, maxY: number } {
    if (grapheme instanceof HeadGrapheme) {
      const footprint = {...grapheme.getMaxFootprint()};

      footprint.left += grapheme.x;
      footprint.right += grapheme.x;
      footprint.top += grapheme.y;
      footprint.bottom += grapheme.y;
      
      grapheme.attachs.forEach((attach) => {
        // Right Ear
        if (attach.id === 2) {
          const xDiff = Math.abs(attachSpec[grapheme.idNumberToKey(2) as keyof typeof attachSpec].max.right - headSpec.max.right);
          footprint.right += xDiff;
        // Left Ear
        } else if (attach.id === 3) {
          const xDiff = Math.abs(attachSpec[grapheme.idNumberToKey(3) as keyof typeof attachSpec].max.left - headSpec.max.left);
          footprint.left -= xDiff;
        // Neck
        } else if (attach.id === 27) {
          const yDiff = Math.abs(attachSpec[grapheme.idNumberToKey(27) as keyof typeof attachSpec].max.bottom - headSpec.max.bottom);
          footprint.bottom += yDiff;
        }
      });

      return {
        minX: footprint.left,
        minY: footprint.top,
        maxX: footprint.right,
        maxY: footprint.bottom
      }
    } else {
      const corners = this.calculateRotatedGraphemeCorners(grapheme);
  
      return {
        minX: Math.min(corners.topLeft.x, corners.topRight.x, corners.bottomLeft.x, corners.bottomRight.x),
        minY: Math.min(corners.topLeft.y, corners.topRight.y, corners.bottomLeft.y, corners.bottomRight.y),
        maxX: Math.max(corners.topLeft.x, corners.topRight.x, corners.bottomLeft.x, corners.bottomRight.x),
        maxY: Math.max(corners.topLeft.y, corners.topRight.y, corners.bottomLeft.y, corners.bottomRight.y)
      }
    }

  }

  public calculateRotatedGraphemeCenter(grapheme: Grapheme): { x: number, y: number } {
    const rotatedFootprint = this.calculateRotatedGraphemeFootprint(grapheme);

    return {
      x: (rotatedFootprint.minX + rotatedFootprint.maxX) / 2,
      y: (rotatedFootprint.minY + rotatedFootprint.maxY) / 2
    }
  }

  // TODO: get the dark and light streams
  public requestStreams(graphemes: {type: 'handconf' | 'location' | 'movement' | 'plane' | 'attach' | 'head', id: number}[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const fetchPromises: Promise<any>[] = [];

      graphemes.forEach(({ type, id }) => {
        let streamsArray: any[];
        let path: string;

        switch (type) {
          case 'handconf':
            streamsArray = this.handconfStreams;
            path = `../assets/light/params/handconf/${String(id).padStart(2, '0')}.svg`;
            break;
          case 'location':
            streamsArray = this.locationStreams;
            path = `../assets/light/params/location/${String(id).padStart(2, '0')}.svg`;
            break;
          case 'movement':
            streamsArray = this.movementStreams;
            path = `../assets/light/params/movement/${String(id).padStart(2, '0')}.svg`;
            break;
          case 'plane':
            streamsArray = this.planeStreams;
            path = '../assets/light/params/plane.svg';
            id = 0; // There is only one plane grapheme, so there is no id, use 0 to use the first element of the array.
            break;
          case 'attach':
            streamsArray = this.attachStreams;
            path = `../assets/light/params/attach/${String(id).padStart(2, '0')}.svg`;
            break;
          case 'head':
            streamsArray = this.headStreams;
            path = `../assets/light/params/head.svg`;
            id = 0; // There is only one head grapheme, so there is no id, use 0 to use the first element of the array.
            break;
          default:
            throw new Error(`Invalid grapheme type: ${type}`);
        }

        if (streamsArray[id] === undefined) {
          fetchPromises.push(
            fetch(path)
            .then(response => response.text())
            .then(text => {
              streamsArray[id] = text;
            })
            .catch(error => reject(error))
          );
        }
      });

      Promise.all(fetchPromises)
      .then(() => resolve())
      .catch(error => reject(error));
    });
  }

  public static readonly locationAddList: {type: 'location' | 'head', attachs: number[], id: number, icon: string}[] = [
    // Torso
    {
      type: 'location',
      attachs: [],
      id: 1,
      icon: '/params/precomposed/location/01.svg'
    },
    // Head
    {
      type: 'head',
      attachs: [],
      id: -1,
      icon: '/params/precomposed/location/02.svg'
    },
    // Nose
    {
      type: 'head',
      attachs: [1],
      id: -1,
      icon: '/params/precomposed/location/03.svg'
    },
    // Ears
    {
      type: 'head',
      attachs: [2, 3],
      id: -1,
      icon: '/params/precomposed/location/04.svg'
    },
    // Right ear
    {
      type: 'head',
      attachs: [2],
      id: -1,
      icon: '/params/precomposed/location/05.svg'
    },
    // Left ear
    {
      type: 'head',
      attachs: [3],
      id: -1,
      icon: '/params/precomposed/location/06.svg'
    },
    // Eyes
    {
      type: 'head',
      attachs: [4],
      id: -1,
      icon: '/params/precomposed/location/07.svg'
    },
    // Eyebrows
    {
      type: 'head',
      attachs: [16],
      id: -1,
      icon: '/params/precomposed/location/08.svg'
    },
    // Teeth
    {
      type: 'head',
      attachs: [18],
      id: -1,
      icon: '/params/precomposed/location/09.svg'
    },
    // Mouth
    {
      type: 'head',
      attachs: [19],
      id: -1,
      icon: '/params/precomposed/location/10.svg'
    },
    // Tongue out
    {
      type: 'head',
      attachs: [24],
      id: -1,
      icon: '/params/precomposed/location/11.svg'
    },
    // Extended left arm
    {
      type: 'location',
      attachs: [],
      id: 2,
      icon: '/params/precomposed/location/12.svg'
    },
    // Extended right arm
    {
      type: 'location',
      attachs: [],
      id: 3,
      icon: '/params/precomposed/location/13.svg'
    },
    // Bent left arm
    {
      type: 'location',
      attachs: [],
      id: 4,
      icon: '/params/precomposed/location/14.svg'
    },
    // Bent left arm
    {
      type: 'location',
      attachs: [],
      id: 5,
      icon: '/params/precomposed/location/15.svg'
    },
    // Neck
    {
      type: 'head',
      attachs: [27],
      id: -1,
      icon: '/params/precomposed/location/16.svg'
    }
  ];

  public static readonly faceexpAddList: {attachs: number[], icon: string}[] = [
    // Neutral
    {
      attachs: [19],
      icon: '/params/precomposed/faceexp/01.svg'
    },
    // Look ahead
    {
      attachs: [4],
      icon: '/params/precomposed/faceexp/02.svg'
    },
    // Look to the left
    {
      attachs: [5],
      icon: '/params/precomposed/faceexp/03.svg'
    },
    // Look to the right
    {
      attachs: [6],
      icon: '/params/precomposed/faceexp/04.svg'
    },
    // Look up
    {
      attachs: [7],
      icon: '/params/precomposed/faceexp/05.svg'
    },
    // Look down
    {
      attachs: [8],
      icon: '/params/precomposed/faceexp/06.svg'
    },
    // Wide eyes
    {
      attachs: [9],
      icon: '/params/precomposed/faceexp/07.svg'
    },
    // Right eye closed
    {
      attachs: [10],
      icon: '/params/precomposed/faceexp/08.svg'
    },
    // Left eye closed
    {
      attachs: [11],
      icon: '/params/precomposed/faceexp/09.svg'
    },
    // Both eyes closed
    {
      attachs: [12],
      icon: '/params/precomposed/faceexp/10.svg'
    },
    // Inflated cheeks
    {
      attachs: [13, 14],
      icon: '/params/precomposed/faceexp/11.svg'
    },
    // Inflated cheeks with upper and lower lips extended ahead
    {
      attachs: [13, 14, 25],
      icon: '/params/precomposed/faceexp/12.svg'
    },
    // Inflated right cheek
    {
      attachs: [13],
      icon: '/params/precomposed/faceexp/13.svg'
    },
    // Inflated left cheek
    {
      attachs: [14],
      icon: '/params/precomposed/faceexp/14.svg'
    },
    // Angled down eyebrows
    {
      attachs: [15],
      icon: '/params/precomposed/faceexp/15.svg'
    },
    // Angled up eyebrows
    {
      attachs: [17],
      icon: '/params/precomposed/faceexp/16.svg'
    },
    // Smile
    {
      attachs: [20],
      icon: '/params/precomposed/faceexp/17.svg'
    },
    // Sad
    {
      attachs: [21],
      icon: '/params/precomposed/faceexp/18.svg'
    },
    // Sad with angled down eyebrows
    {
      attachs: [15, 21],
      icon: '/params/precomposed/faceexp/19.svg'
    },
    // Open mouth vertical
    {
      attachs: [22],
      icon: '/params/precomposed/faceexp/20.svg'
    },
    // Open mouth horizontal
    {
      attachs: [23],
      icon: '/params/precomposed/faceexp/21.svg'
    },
    // Tongue out
    {
      attachs: [24],
      icon: '/params/precomposed/faceexp/22.svg'
    },
    // Extend the upper and lower lips ahead
    {
      attachs: [25],
      icon: '/params/precomposed/faceexp/23.svg'
    },
    // Lips in a tilde shape
    {
      attachs: [26],
      icon: '/params/precomposed/faceexp/24.svg'
    },
  ];
}