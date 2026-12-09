# Sealed: `GCodePreview` and its options

The entry class. Every public member is sealed.

```ts
declare class GCodePreview {
  onJobUpdated?: (job: Job) => void;
  onStreamEnd?: () => void;
  job: Job;
  get sceneManager(): SceneManager;
  get parser(): Parser;
  get countLayers(): number;
  constructor(opts: GCodePreviewOptions);
  clear(): void;
  processGCode(gcode: string | string[]): Promise<void>;
  processGCodeStream(gcode: string | string[] | ReadableStream, options?: {
    render?: boolean;
  }): Promise<void>;
  readStream(stream: ReadableStream, options?: {
    render?: boolean;
  }): Promise<void>;
  executeCommands(commands: GCodeCommand[]): void;
  dispose(): void;
}
```

`GCodePreviewOptions` is the only way to configure a preview at construction.
`LibOptions` is not exported by name; its keys are sealed as part of
`GCodePreviewOptions`. `SceneManagerOptions` is in
[scene-manager.md](scene-manager.md).

```ts
type LibOptions = {
  minLayerThreshold?: number;
  droppable?: boolean;
  keepLines?: boolean;
  liveRenderInterval?: number;
  arcChordTolerance?: number;
};

type GCodePreviewOptions = LibOptions & SceneManagerOptions;
```

Part of [0002](../0002-sealed-public-api.md).
