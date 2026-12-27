import { Grid } from './helpers/grid';
import { AxesHelper, Color, Group, Vector3, Scene } from 'three';
import { LineBox } from './helpers/line-box';
import { type Disposable } from './helpers/three-utils';

/**
 * Spacing in mm between the lines of the build plate grid: `[large, small]`.
 * A single number, or an array without `small`, draws the large grid only.
 * A size that isn't a positive, finite number draws no grid.
 */
export type GridSize = number | readonly [large: number, small?: number];

const DEFAULT_LARGE_GRID = 10;
const DEFAULT_SMALL_GRID = 1;

/** Sizes that can't be drawn become 0; stepping by one of them would never reach the edge of the plate */
const drawableSize = (size: number): number => (Number.isFinite(size) && size > 0 ? size : 0);

/**
 * The dimensions a caller supplies to describe a build volume
 * @interface
 */
export type BuildVolumeDef = {
  /** Width of the build volume in mm */
  x: number;
  /** Depth of the build volume in mm */
  y: number;
  /** Height of the build volume in mm */
  z: number;
  /** Grid line spacing in mm, as `[large, small]` or just the large size. Defaults to `[10]`. */
  gridSize?: GridSize;
  /**
   * Whether the finer secondary grid is drawn on the build plate. Ignored when `gridSize` is set.
   * @deprecated Use `gridSize` instead: `[10, 1]` for `true`, `[10]` for `false`.
   */
  smallGrid?: boolean;
};

/**
 * Represents the build volume of a 3D printer.
 */
export class BuildVolume {
  /** Width of the build volume in mm */
  private _x: number;
  /** Depth of the build volume in mm */
  private _y: number;
  /** Height of the build volume in mm */
  private _z: number;
  /** Spacing of the main grid in mm, 0 when it isn't drawn */
  private _largeGridSize = DEFAULT_LARGE_GRID;
  /** Spacing of the finer secondary grid in mm, 0 when it isn't drawn */
  private _smallGridSize = 0;
  /** Color used for the grid */
  private gridColor: Color = new Color(0x888888); // Default grid color
  private smallGridColor: Color = new Color(0x444444); // Default small grid color

  /** List of disposable objects that need cleanup */
  private _group: Group | null = null;

  /**
   * Creates a new BuildVolume instance
   * @param x - Width in mm
   * @param y - Depth in mm
   * @param z - Height in mm
   * @param smallGrid - Whether to show a small grid; `undefined` keeps the default
   * @param scene - The Three.js scene to add the build volume to
   * @param gridSize - Grid line spacing in mm; takes precedence over `smallGrid`
   */
  constructor(
    x: number,
    y: number,
    z: number,
    smallGrid: boolean | undefined,
    private scene: Scene,
    gridSize?: GridSize
  ) {
    // Negative dimensions clamp to 0, like the setters
    this._x = Math.max(0, x);
    this._y = Math.max(0, y);
    this._z = Math.max(0, z);
    if (gridSize !== undefined) {
      this.setGridSizes(gridSize);
    } else if (smallGrid) {
      this._smallGridSize = DEFAULT_SMALL_GRID;
    }
  }

  /** Width of the build volume in mm */
  get x(): number {
    return this._x;
  }
  set x(value: number) {
    this._x = value;
    if (this._x < 0) {
      this._x = 0;
    }
    this.update(); // Update the build volume when x changes
  }
  /** Depth of the build volume in mm */
  get y(): number {
    return this._y;
  }
  set y(value: number) {
    this._y = value;
    if (this._y <= 0) {
      this._y = 0;
    }
    this.update(); // Update the build volume when y changes
  }
  /** Height of the build volume in mm */
  get z(): number {
    return this._z;
  }
  set z(value: number) {
    this._z = value;
    if (this._z < 0) {
      this._z = 0;
    }
    this.update(); // Update the build volume when z changes
  }
  /** Grid line spacing in mm, as `[large, small]`, or `[large]` when there is no small grid */
  get gridSize(): GridSize {
    return this._smallGridSize > 0 ? [this._largeGridSize, this._smallGridSize] : [this._largeGridSize];
  }
  set gridSize(value: GridSize | undefined) {
    const [large, small] = [this._largeGridSize, this._smallGridSize];
    this.setGridSizes(value ?? DEFAULT_LARGE_GRID);
    if (this._largeGridSize !== large || this._smallGridSize !== small) {
      this.update(); // Update the build volume when gridSize changes
    }
  }
  /**
   * Whether the finer secondary grid is drawn on the build plate
   * @deprecated Use `gridSize` instead.
   */
  get smallGrid(): boolean {
    return this._smallGridSize > 0;
  }
  set smallGrid(value: boolean | undefined) {
    if (this.smallGrid !== (value ?? false)) {
      this.gridSize = value ? [this._largeGridSize, DEFAULT_SMALL_GRID] : [this._largeGridSize];
    }
  }

  private setGridSizes(value: GridSize): void {
    const [large, small = 0] = typeof value === 'number' ? [value] : value;
    this._largeGridSize = drawableSize(large);
    this._smallGridSize = drawableSize(small);
  }

  /**
   * Updates the build volume visualization in the scene.
   * If the group doesn't exist, it creates and adds it to the scene.
   *
   * TODO: move this to a more appropriate place, like a scene manager
   */
  update(): void {
    if (this._group) {
      this.scene.remove(this._group);
      // It's important to dispose of the old group's children properly
      this._group.children.forEach((child) => {
        const disposable = child as unknown as Disposable;
        if (typeof disposable.dispose === 'function') {
          disposable.dispose();
        }
      });
      this._group.clear();
    }

    if (this.x <= 0 || this.y <= 0) return; // No need to create a build volume if dimensions are invalid

    this._group = this.createGroup();
    this.scene.add(this._group);
  }

  /**
   * Creates and positions the XYZ axes helper for the build volume
   * @returns Configured AxesHelper instance
   */
  createAxes(): AxesHelper {
    const axes = new AxesHelper(10);

    const scale = new Vector3(1, 1, 1);
    scale.z *= -1;

    axes.scale.multiply(scale);

    return axes;
  }

  /**
   * Creates a grid visualization for the build volume's base
   * @returns Configured Grid instance
   */
  createGrid(size = 1, color: Color): Grid {
    const grid = new Grid(this.x, size, this.y, size, color);
    // const grid = new GridHelper(200,10, color, color);
    return grid;
  }

  /**
   * Creates a wireframe box representing the build volume boundaries
   * @returns Configured LineBox instance
   */
  createLineBox(): LineBox {
    const lineBox = new LineBox(this.x, this.z, this.y, this.gridColor, false);
    return lineBox;
  }

  /**
   * Creates a group containing all visualization elements (box, grid, axes)
   * @returns Group containing all build volume visualizations
   */
  createGroup(): Group {
    const group = new Group();
    group.name = 'BuildVolume';
    group.add(this.createLineBox());
    if (this._smallGridSize > 0) {
      group.add(this.createGrid(this._smallGridSize, this.smallGridColor)); // Darker grid for better visibility
    }
    if (this._largeGridSize > 0) {
      group.add(this.createGrid(this._largeGridSize, this.gridColor));
    }
    group.add(this.createAxes());

    return group;
  }

  /**
   * Cleans up all disposable resources created by this build volume
   * and removes the group from the scene.
   */
  dispose(): void {
    if (this._group) {
      this.scene.remove(this._group);
      this._group.children.forEach((child) => {
        const disposable = child as unknown as Disposable;
        if (typeof disposable.dispose === 'function') {
          disposable.dispose();
        }
      });
      this._group.clear();
      this._group = null;
    }
  }
}
