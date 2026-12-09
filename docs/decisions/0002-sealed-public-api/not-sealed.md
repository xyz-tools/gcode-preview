# Not sealed

Members the published `dist/gcode-preview.d.ts` shows that are outside the
contract. They can change or go in any release. `private` members are left
out: TypeScript already hides them.

## `SceneManager`

The three.js objects are there to be used, but their shape follows the installed `three` version, not this contract.

- `scene`
- `camera`
- `renderer`
- `controls`
- `lastRenderTime`
- `onFrameRendered`
- `animate` (already tagged `@internal`)
- `renderProgressive` (already tagged `@internal`)

## `Job`

The hooks the interpreter drives while it executes commands.

- `metadata`
- `beginCommand`
- `derivesAnything` (already tagged `@internal`)
- `deriveMoveDimensions`
- `continuePath`

## `Path`

Building, splitting and rendering a path.

- `static DEFAULT_EXTRUSION_WIDTH`
- `static DEFAULT_LINE_HEIGHT`
- `constructor`
- `addPoint`
- `updateDimensions` (already tagged `@internal`)
- `hasVaryingDimensions` (already tagged `@internal`)
- `extrusionWidthAt` (already tagged `@internal`)
- `lineHeightAt` (already tagged `@internal`)
- `splitLastSegment`
- `checkLineContinuity`
- `path`
- `geometry`
- `line`

## `Layer`

- `constructor`

## `State`

- `static initial`

## `BoundingBox`

- `update`

## `Thumbnail`

- `charLength`
- `chars`
- `constructor`
- `static parse`

## `BuildVolume`

Returned by `sceneManager.buildVolume`.

- `constructor`
- `x`
- `y`
- `z`
- `smallGrid`
- `update`
- `createAxes`
- `createGrid`
- `createLineBox`
- `createGroup`
- `dispose`

## `LineBox`

Returned by `sceneManager.boundingBoxMesh`; a three.js `LineSegments`.

- `constructor`
- `static createBoxGeometry`
- `dispose`

## `Grid`

Returned by `BuildVolume.createGrid`.

- `constructor`
- `type`
- `dispose`

## `GCodeVector3`

A three.js `Vector3`; only that much is sealed.

- `constructor`
- `toVector3`
- `static fromVector3`

## Everything else in `src/`

Modules that are not reachable from the entry point at all, such as
`ObjectsManager`, `Interpreter`, the indexers, `ExtrusionGeometry` and
the slicer metadata parsers.

Part of [0002](../0002-sealed-public-api.md).
