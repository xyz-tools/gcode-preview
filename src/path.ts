import { BufferGeometry, Vector3 } from 'three';
import { ExtrusionGeometry } from './extrusion-geometry';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';

/**
 * Type of path movement
 */
export enum PathType {
  /** Travel move (non-extrusion) */
  Travel = 'Travel',
  /** Extrusion move (material deposition) */
  Extrusion = 'Extrusion'
}

/**
 * Represents a path in 3D space with associated properties
 * @remarks
 * Used to store and manipulate G-code path data including vertices,
 * extrusion parameters, and tool information
 */
export class Path {
  /** Default extrusion width, used when neither the path nor the renderer supplies one */
  static readonly DEFAULT_EXTRUSION_WIDTH = 0.6;

  /** Default line height, used when neither the path nor the renderer supplies one */
  static readonly DEFAULT_LINE_HEIGHT = 0.2;

  /** Type of path movement */
  public travelType: PathType;

  /**
   * Width of extruded material the file announced or implied, or `undefined`
   * when it did neither
   * @remarks
   * {@link extrusionWidthIsDerived} tells the two sources apart.
   * When the dimensions changed mid-path (see {@link updateDimensions}) this
   * holds the most recent width; the earlier widths live per point.
   */
  public extrusionWidth?: number;

  /**
   * Height of extruded line the file announced or implied, or `undefined`
   * when it did neither
   * @remarks
   * {@link lineHeightIsDerived} tells the two sources apart.
   * When the dimensions changed mid-path (see {@link updateDimensions}) this
   * holds the most recent height; the earlier heights live per point.
   */
  public lineHeight?: number;

  /** Backs {@link extrusionWidthIsDerived}; changed only through {@link updateDimensions} */
  private _extrusionWidthIsDerived: boolean;

  /** Backs {@link lineHeightIsDerived}; changed only through {@link updateDimensions} */
  private _lineHeightIsDerived: boolean;

  /** Tool number used for this path */
  public tool: number;

  /** Index of the layer this path belongs to, set by the LayersIndexer; undefined for non-planar jobs */
  public layerIndex?: number;

  /** Internal storage for path vertices */
  private _vertices: number[];

  /**
   * Per-point [width, height, origin] triples, parallel to the vertices. Only
   * allocated once the dimensions change mid-path; a path with uniform
   * dimensions keeps the scalars alone. `NaN` encodes "unknown" (neither
   * announced nor derived), so the render-time fallback still applies per
   * point. The origin has bit 0 set for a derived width and bit 1 for a
   * derived height.
   */
  private _pointDims?: number[];

  /**
   * Creates a new Path instance
   * @param travelType - Type of path movement
   * @param extrusionWidth - Width of extruded material, when known
   * @param lineHeight - Height of extruded line, when known
   * @param tool - Tool number (default: 0)
   * @param extrusionWidthIsDerived - Whether the width was derived from the moves (default: announced)
   * @param lineHeightIsDerived - Whether the height was derived from the moves (default: announced)
   * @remarks
   * See {@link resolveExtrusionWidthAt} for how a path's own dimensions rank
   * against the renderer's global setting at render time.
   */
  constructor(
    travelType: PathType,
    extrusionWidth?: number,
    lineHeight?: number,
    tool = 0,
    extrusionWidthIsDerived = false,
    lineHeightIsDerived = false
  ) {
    this.travelType = travelType;
    this._vertices = [];
    this.extrusionWidth = extrusionWidth;
    this.lineHeight = lineHeight;
    this.tool = tool;
    this._extrusionWidthIsDerived = extrusionWidthIsDerived;
    this._lineHeightIsDerived = lineHeightIsDerived;
  }

  /**
   * Whether {@link extrusionWidth} was derived from the moves instead of announced by the slicer
   * @remarks
   * The renderer's own width outranks a derived one but not an announced one,
   * so the origin has to travel with the value.
   * @internal
   */
  get extrusionWidthIsDerived(): boolean {
    return this._extrusionWidthIsDerived;
  }

  /**
   * Whether {@link lineHeight} was derived from the moves instead of announced by the slicer
   * @internal
   */
  get lineHeightIsDerived(): boolean {
    return this._lineHeightIsDerived;
  }

  /** The per-point origin bits for the dimensions current right now */
  private get derivedBits(): number {
    return (this._extrusionWidthIsDerived ? 1 : 0) | (this._lineHeightIsDerived ? 2 : 0);
  }

  /**
   * Gets the path's vertices as a flat array of numbers
   * @returns Array of vertex coordinates in [x,y,z] order
   */
  get vertices(): number[] {
    return this._vertices;
  }

  /**
   * Adds a new point to the path
   * @param x - X coordinate
   * @param y - Y coordinate
   * @param z - Z coordinate
   */
  addPoint(x: number, y: number, z: number): void {
    this._vertices.push(x, y, z);
    this._pointDims?.push(this.extrusionWidth ?? NaN, this.lineHeight ?? NaN, this.derivedBits);
  }

  /**
   * Changes the extrusion dimensions for the points added from here on
   * @param extrusionWidth - Width for the upcoming points, when known
   * @param lineHeight - Height for the upcoming points, when known
   * @param extrusionWidthIsDerived - Whether that width was derived from the moves (default: announced)
   * @param lineHeightIsDerived - Whether that height was derived from the moves (default: announced)
   * @remarks
   * The first mid-path change switches the path to per-point dimensions: the
   * points added so far keep the dimensions they were added under, and each
   * later point records the dimensions current at its own add. This is what
   * lets one path span slicer dimension changes (`;WIDTH:` / `;HEIGHT:`)
   * instead of being broken apart at every change — the path used to be
   * split here, which multiplied path counts on adaptive-layer-height files.
   * @internal
   */
  updateDimensions(
    extrusionWidth?: number,
    lineHeight?: number,
    extrusionWidthIsDerived = false,
    lineHeightIsDerived = false
  ): void {
    if (
      extrusionWidth === this.extrusionWidth &&
      lineHeight === this.lineHeight &&
      extrusionWidthIsDerived === this._extrusionWidthIsDerived &&
      lineHeightIsDerived === this._lineHeightIsDerived
    ) {
      return;
    }
    if (this._pointDims === undefined) {
      const dims = new Array<number>(this._vertices.length);
      const derivedBits = this.derivedBits;
      for (let i = 0; i < dims.length; i += 3) {
        dims[i] = this.extrusionWidth ?? NaN;
        dims[i + 1] = this.lineHeight ?? NaN;
        dims[i + 2] = derivedBits;
      }
      this._pointDims = dims;
    }
    this.extrusionWidth = extrusionWidth;
    this.lineHeight = lineHeight;
    this._extrusionWidthIsDerived = extrusionWidthIsDerived;
    this._lineHeightIsDerived = lineHeightIsDerived;
  }

  /**
   * Whether the extrusion dimensions changed somewhere along the path
   * @internal
   */
  get hasVaryingDimensions(): boolean {
    return this._pointDims !== undefined;
  }

  /**
   * Gets the extrusion width at a given point of the path
   * @param pointIndex - Index of the point (not the flat vertex offset)
   * @returns The width the point was added under, or `undefined` when
   * the file neither announced nor implied one
   * @internal
   */
  extrusionWidthAt(pointIndex: number): number | undefined {
    if (this._pointDims === undefined) {
      return this.extrusionWidth;
    }
    const width = this._pointDims[pointIndex * 3];
    return Number.isNaN(width) ? undefined : width;
  }

  /**
   * Gets the line height at a given point of the path
   * @param pointIndex - Index of the point (not the flat vertex offset)
   * @returns The height the point was added under, or `undefined` when
   * the file neither announced nor implied one
   * @internal
   */
  lineHeightAt(pointIndex: number): number | undefined {
    if (this._pointDims === undefined) {
      return this.lineHeight;
    }
    const height = this._pointDims[pointIndex * 3 + 1];
    return Number.isNaN(height) ? undefined : height;
  }

  /**
   * Resolves the width a point renders at
   * @param pointIndex - Index of the point (not the flat vertex offset)
   * @param supplied - The renderer's global width, when the caller set one
   * @returns The first that exists of: the width the slicer announced, the
   * supplied one, the one derived from the moves, the built-in default
   * @remarks
   * A supplied width is a decision and a derived one an inference, so the
   * decision wins -- but only while it is set. Resolving at render time, and
   * not when the path is built, is what lets clearing the setting bring the
   * derived width back.
   * @internal
   */
  resolveExtrusionWidthAt(pointIndex: number, supplied?: number): number {
    const isDerived =
      this._pointDims === undefined ? this._extrusionWidthIsDerived : (this._pointDims[pointIndex * 3 + 2] & 1) !== 0;
    const own = this.extrusionWidthAt(pointIndex);
    return (isDerived ? undefined : own) ?? supplied ?? own ?? Path.DEFAULT_EXTRUSION_WIDTH;
  }

  /**
   * Resolves the height a point renders at, ranked like {@link resolveExtrusionWidthAt}
   * @param pointIndex - Index of the point (not the flat vertex offset)
   * @param supplied - The renderer's global line height, when the caller set one
   * @returns The announced, else supplied, else derived, else built-in height
   * @internal
   */
  resolveLineHeightAt(pointIndex: number, supplied?: number): number {
    const isDerived =
      this._pointDims === undefined ? this._lineHeightIsDerived : (this._pointDims[pointIndex * 3 + 2] & 2) !== 0;
    const own = this.lineHeightAt(pointIndex);
    return (isDerived ? undefined : own) ?? supplied ?? own ?? Path.DEFAULT_LINE_HEIGHT;
  }

  /**
   * Splits the path into its final segment and the body that precedes it.
   * @returns The last two points as `segment`, and everything up to and including
   * the segment's first point as `body` (null when the path is a single segment).
   * Both carry this path's travel type, extrusion settings and tool.
   * @remarks
   * Requires at least two points; used to draw the final segment of a print in
   * its own highlight color while the rest of the path keeps another one.
   */
  splitLastSegment(): { body: Path | null; segment: Path } {
    const pointCount = this._vertices.length / 3;
    const segment = this.subPath(pointCount - 2, pointCount);
    const body = pointCount > 2 ? this.subPath(0, pointCount - 1) : null;
    return { body, segment };
  }

  /** Builds a path carrying this path's extrusion settings over a range of points (end exclusive). */
  private subPath(start: number, end: number): Path {
    const path = new Path(
      this.travelType,
      this.extrusionWidth,
      this.lineHeight,
      this.tool,
      this._extrusionWidthIsDerived,
      this._lineHeightIsDerived
    );
    path._vertices = this._vertices.slice(start * 3, end * 3);
    if (this._pointDims !== undefined) {
      path._pointDims = this._pointDims.slice(start * 3, end * 3);
      // The scalars describe "the points added from now on"; for a finished
      // slice that is its last point's dimensions.
      const lastWidth = path._pointDims[path._pointDims.length - 3];
      const lastHeight = path._pointDims[path._pointDims.length - 2];
      const lastDerived = path._pointDims[path._pointDims.length - 1];
      path.extrusionWidth = Number.isNaN(lastWidth) ? undefined : lastWidth;
      path.lineHeight = Number.isNaN(lastHeight) ? undefined : lastHeight;
      path._extrusionWidthIsDerived = (lastDerived & 1) !== 0;
      path._lineHeightIsDerived = (lastDerived & 2) !== 0;
    }
    return path;
  }

  /**
   * Checks if a point continues the current line
   * @param x - X coordinate to check
   * @param y - Y coordinate to check
   * @param z - Z coordinate to check
   * @returns True if the point matches the last point in the path
   */
  checkLineContinuity(x: number, y: number, z: number): boolean {
    if (this._vertices.length < 3) {
      return false;
    }

    const lastX = this._vertices[this._vertices.length - 3];
    const lastY = this._vertices[this._vertices.length - 2];
    const lastZ = this._vertices[this._vertices.length - 1];

    return x === lastX && y === lastY && z === lastZ;
  }

  /**
   * Converts the path's vertices to an array of Vector3 points
   * @returns Array of Vector3 points
   */
  path(): Vector3[] {
    const path: Vector3[] = [];

    for (let i = 0; i < this._vertices.length; i += 3) {
      path.push(new Vector3(this._vertices[i], this._vertices[i + 1], this._vertices[i + 2]));
    }
    return path;
  }

  /**
   * Creates a 3D geometry from the path
   * @param opts - Geometry options
   * @param opts.extrusionWidthFallback - The renderer's global width, for points the slicer announced none for
   * @param opts.lineHeightFallback - The renderer's global height, for points the slicer announced none for
   * @returns BufferGeometry representing the path, or null when the path has
   *   fewer than 2 points
   * @remarks
   * Dimensions resolve per point (see {@link resolveExtrusionWidthAt}): the
   * value the slicer announced wins, then the caller's fallback (the
   * renderer's global setting), then the value derived from the moves, then
   * the built-in defaults. A path whose points all resolve to one pair --
   * because its dimensions never changed, or because the caller's fallback
   * outranks every change -- is built from that single pair.
   */
  geometry(opts: { extrusionWidthFallback?: number; lineHeightFallback?: number } = {}): BufferGeometry | null {
    if (this._vertices.length < 6) {
      // a path needs at least 2 points to be valid
      console.warn('Path has less than 6 points, returning null');
      return null;
    }

    const { extrusionWidthFallback, lineHeightFallback } = opts;

    const pointCount = this._vertices.length / 3;
    const firstWidth = this.resolveExtrusionWidthAt(0, extrusionWidthFallback);
    const firstHeight = this.resolveLineHeightAt(0, lineHeightFallback);

    // The first point that resolves differently from the first one, if any
    let firstChange = pointCount;
    if (this._pointDims !== undefined) {
      for (let i = 1; i < pointCount; i++) {
        if (
          this.resolveExtrusionWidthAt(i, extrusionWidthFallback) !== firstWidth ||
          this.resolveLineHeightAt(i, lineHeightFallback) !== firstHeight
        ) {
          firstChange = i;
          break;
        }
      }
    }
    if (firstChange === pointCount) {
      return new ExtrusionGeometry(this.path(), firstWidth, firstHeight, 4);
    }

    const widths = new Float32Array(pointCount).fill(firstWidth, 0, firstChange);
    const heights = new Float32Array(pointCount).fill(firstHeight, 0, firstChange);
    for (let i = firstChange; i < pointCount; i++) {
      widths[i] = this.resolveExtrusionWidthAt(i, extrusionWidthFallback);
      heights[i] = this.resolveLineHeightAt(i, lineHeightFallback);
    }
    return new ExtrusionGeometry(this.path(), widths, heights, 4);
  }

  /**
   * Creates a line geometry from the path
   * @returns LineSegmentsGeometry representing the path
   */
  line(): LineSegmentsGeometry {
    const lineVertices = [];
    for (let i = 0; i < this._vertices.length - 3; i += 3) {
      lineVertices.push(this._vertices[i], this._vertices[i + 1], this._vertices[i + 2]);
      lineVertices.push(this._vertices[i + 3], this._vertices[i + 4], this._vertices[i + 5]);
    }

    return new LineSegmentsGeometry().setPositions(lineVertices);
  }
}
