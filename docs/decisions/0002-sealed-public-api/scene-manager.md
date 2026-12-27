# Sealed: `SceneManager` and its options

Reached as `preview.sceneManager`. The accessors below are the runtime
counterpart of the constructor options.

```ts
type SceneManagerOptions = {
  buildVolume?: BuildVolumeDef;
  backgroundColor?: ColorRepresentation;
  canvas?: HTMLCanvasElement;
  endLayer?: number;
  extrusionColor?: ColorRepresentation | ColorRepresentation[];
  initialCameraPosition?: number[];
  lastSegmentColor?: ColorRepresentation;
  lineWidth?: number;
  lineHeight?: number;
  minLayerThreshold?: number;
  renderExtrusion?: boolean;
  renderTravel?: boolean;
  startLayer?: number;
  topLayerColor?: ColorRepresentation;
  travelColor?: ColorRepresentation;
  disableGradient?: boolean;
  extrusionWidth?: number;
  renderTubes?: boolean;
  boundingBoxColor?: ColorRepresentation;
  orthographic?: boolean;
};

type BuildVolumeDef = {
  x: number;
  y: number;
  z: number;
  smallGrid?: boolean;
};
```

```ts
declare class SceneManager {
  canvas: HTMLCanvasElement;
  job: Job;
  static readonly defaultExtrusionColor: Color;
  constructor(opts: SceneManagerOptions, job: Job);
  get buildVolume(): BuildVolume | undefined;
  set buildVolume(value: BuildVolumeDef | undefined);
  get extrusionColor(): Color | Color[];
  set extrusionColor(value: number | string | Color | ColorRepresentation[]);
  get backgroundColor(): Color;
  set backgroundColor(value: number | string | Color);
  get travelColor(): Color;
  set travelColor(value: number | string | Color);
  get topLayerColor(): ColorRepresentation | undefined;
  set topLayerColor(value: ColorRepresentation | undefined);
  get lastSegmentColor(): ColorRepresentation | undefined;
  set lastSegmentColor(value: ColorRepresentation | undefined);
  get boundingBoxColor(): ColorRepresentation | undefined;
  set boundingBoxColor(value: ColorRepresentation | undefined);
  get startLayer(): number | undefined;
  set startLayer(value: number | undefined);
  get renderExtrusion(): boolean;
  set renderExtrusion(value: boolean);
  get renderTravel(): boolean;
  set renderTravel(value: boolean);
  get renderTubes(): boolean;
  set renderTubes(value: boolean);
  get boundingBoxMesh(): LineBox | undefined;
  get lineWidth(): number | undefined;
  set lineWidth(value: number | undefined);
  get lineHeight(): number | undefined;
  set lineHeight(value: number | undefined);
  get extrusionWidth(): number | undefined;
  set extrusionWidth(value: number | undefined);
  get disableGradient(): boolean;
  set disableGradient(value: boolean);
  updateClippingPlanes(): void;
  get endLayer(): number | undefined;
  set endLayer(value: number | undefined);
  get singleLayerMode(): boolean;
  set singleLayerMode(value: boolean);
  get ambientLight(): number;
  set ambientLight(value: number);
  get directionalLight(): number;
  set directionalLight(value: number);
  get brightness(): number;
  set brightness(value: number);
  get orthographic(): boolean;
  set orthographic(value: boolean);
  render(): void;
  renderAnimated(pathCount?: number | undefined): Promise<void>;
  clear(): void;
  resize(): void;
  dispose(): void;
}
```

`Color` and `ColorRepresentation` are three.js types. `buildVolume` and
`boundingBoxMesh` are sealed as getters; the members of the `BuildVolume`
and `LineBox` objects they return are not (see
[not-sealed.md](not-sealed.md)).

Part of [0002](../0002-sealed-public-api.md).
