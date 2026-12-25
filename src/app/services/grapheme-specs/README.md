# Grapheme Specifications & Geometry

`GraphemeSpecsService` is the single read-only source of truth for:
- Compiled parameter specs and presets imported from `public/params/**/spec.json` and `public/params/config.json`.
- Asset path resolution (`getSvgSrc`, `getIconSrc`, `getAttachmentSvgSrc`).
- Capability rules (`isRotatable`, `isFlippable`, `getLocationFlipPartner`, `isLocationPrimaryOrientation`).
- Pure geometry math (footprints, head+attachment AABB union, rotated corners, bounding boxes, and toolbar anchors).

All domain `Grapheme` objects defined in `grapheme.interface.ts` remain pure, immutable, and free of CSS or DOM state.
