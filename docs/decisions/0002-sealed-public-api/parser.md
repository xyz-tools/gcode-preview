# Sealed: `Parser`, `GCodeCommand` and metadata

Reached as `preview.parser`, or constructed directly to parse without
rendering. Every public member of both classes is sealed.

```ts
type ParserOptions = {
  keepLines?: boolean;
};

declare class Parser {
  metadata: Metadata;
  lines: string[];
  lineCount: number;
  constructor(opts?: ParserOptions);
  parseGCode(input: string | string[]): ParseResult;
  parseCommand(line: string, keepComments?: boolean): GCodeCommand | null;
  parseMetadata(metadata: GCodeCommand[]): Metadata;
}

type ParseResult = {
  metadata: Metadata;
  commands: GCodeCommand[];
};
```

```ts
declare class GCodeCommand {
  src: string;
  gcode: string;
  params: GCodeParameters;
  comment?: string;
  constructor(src: string, gcode: string, params: GCodeParameters, comment?: string);
}

interface GCodeParameters {
  x?: number;
  y?: number;
  z?: number;
  e?: number;
  f?: number;
  i?: number;
  j?: number;
  r?: number;
  t?: number;
  [key: string]: number | undefined;
}
```

The metadata shapes are sealed as declared. A `Thumbnail` is sealed for
reading.

```ts
type Metadata = {
  thumbnails: Record<string, Thumbnail>;
  layerMetadata?: LayerMetadata[];
  extrusionDimensions?: ExtrusionDimensionMetadata[];
  slicerName?: string;
  deriveExtrusionDimensions?: boolean;
  filamentDiameter?: number;
};

interface LayerMetadata {
  layerIndex?: number;
  z?: number;
  height?: number;
  lineIndex: number;
}

interface ExtrusionDimensionMetadata {
  width?: number;
  height?: number;
  lineIndex: number;
}

declare class Thumbnail {
  size: string;
  width: number;
  height: number;
  get src(): string;
  get isValid(): boolean;
}
```

Part of [0002](../0002-sealed-public-api.md).
