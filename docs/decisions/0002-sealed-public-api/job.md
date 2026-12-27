# Sealed: `Job` and what it holds

Reached as `preview.job`: the interpreted print, as paths and layers.

```ts
declare class Job {
  paths: Path[];
  state: State;
  inprogressPath: Path | undefined;
  boundingBox: BoundingBox;
  stats: JobStats;
  constructor(opts?: {
    state?: State;
    minLayerThreshold?: number;
    extrusionWidth?: number;
    lineHeight?: number;
  });
  get extrusions(): Path[];
  get travels(): Path[];
  get toolPaths(): Path[][];
  get layers(): Layer[];
  addPath(path: Path): void;
  finishPath(): void;
  resolvePosition(): {
    x: number;
    y: number;
    z: number;
  };
  breakPath(newType: PathType): Path;
  resumeLastPath(): void;
  get isPlanar(): boolean;
  get countLayers(): number;
}
```

The classes below are not exported by name. They are sealed as what the
members above return, for reading: constructing or mutating one is not part of
the contract.

```ts
declare enum PathType {
  Travel = "Travel",
  Extrusion = "Extrusion"
}

declare class Path {
  travelType: PathType;
  extrusionWidth?: number;
  lineHeight?: number;
  tool: number;
  layerIndex?: number;
  get vertices(): number[];
}

declare class Layer {
  z: number;
  height: number;
  paths: Path[];
}
```

```ts
declare class State {
  x: number | undefined;
  y: number | undefined;
  z: number | undefined;
  e: number;
  relativeExtrusion: boolean;
  positionShift: {
    x: number;
    y: number;
    z: number;
  };
  tool: number;
  extrusionWidth: number | undefined;
  lineHeight: number | undefined;
  units: Units;
  isHomed: boolean;
  applyExtrusion(e: number | undefined): number;
}

type Units = 'mm' | 'in';
```

```ts
declare class JobStats {
  retractions: number;
  deretractions: number;
  feedrateChanges: number;
  others: number;
  points: number;
  extrusionDistance: number;
  recordExtrusion(delta: number): void;
}

declare class BoundingBox {
  get isValid(): boolean;
  get size(): GCodeVector3 | null;
  get center(): GCodeVector3 | null;
  get corners(): {
    min: GCodeVector3;
    max: GCodeVector3;
  } | null;
}
```

`GCodeVector3` is sealed only as a three.js `Vector3`.

Part of [0002](../0002-sealed-public-api.md).
