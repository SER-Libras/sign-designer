declare const brandSymbol: unique symbol;

export type Branded<Base, BrandName> = Base & {
  readonly [brandSymbol]: BrandName,
};

export type GraphemeId = Branded<string, 'GraphemeId'>;

export type GraphemeType = 'handconf' | 'location' | 'head' | 'movement' | 'plane';

export type AddMenuCategory = 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane';

export type ZOrderStepDirection = 'forward' | 'backward' | 'front' | 'back';

export interface Footprint {
  readonly left: number,
  readonly right: number,
  readonly top: number,
  readonly bottom: number,
}

export interface BoundingBox {
  readonly minX: number,
  readonly minY: number,
  readonly maxX: number,
  readonly maxY: number,
}

export interface Point2D {
  readonly x: number,
  readonly y: number,
}

export interface RotatedCorners {
  readonly topLeft: Point2D,
  readonly topRight: Point2D,
  readonly bottomLeft: Point2D,
  readonly bottomRight: Point2D,
}

export interface CatalogItem {
  readonly id: number,
  readonly src: string,
}

export interface LocationPreset {
  readonly type: 'location' | 'head',
  readonly specId: number,
  readonly attachmentIds: readonly number[],
  readonly icon: string,
}

export interface FacialExpressionPreset {
  readonly attachmentIds: readonly number[],
  readonly icon: string,
}

interface BaseGrapheme {
  readonly id: GraphemeId,
  readonly type: GraphemeType,
  readonly x: number,
  readonly y: number,
  readonly locked: boolean,
}

export interface HandconfGrapheme extends BaseGrapheme {
  readonly type: 'handconf',
  readonly specId: number,
  readonly rotation: number,
  readonly flipped: boolean,
}

export interface MovementGrapheme extends BaseGrapheme {
  readonly type: 'movement',
  readonly specId: number,
  readonly rotation: number,
  readonly flipped: boolean,
}

export interface LocationGrapheme extends BaseGrapheme {
  readonly type: 'location',
  readonly specId: number,
}

export interface PlaneGrapheme extends BaseGrapheme {
  readonly type: 'plane',
  readonly rotation: number,
}

export interface HeadGrapheme extends BaseGrapheme {
  readonly type: 'head',
  readonly attachmentIds: readonly number[],
}

export type Grapheme =
  | HandconfGrapheme |
  MovementGrapheme |
  LocationGrapheme |
  PlaneGrapheme |
  HeadGrapheme;

export type RotatableGrapheme = HandconfGrapheme | MovementGrapheme | PlaneGrapheme;

export type FlippableDirectGrapheme = HandconfGrapheme | MovementGrapheme;
