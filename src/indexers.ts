import { Path, PathType } from './path';
import { Layer } from './layer';
import { LayerMetadata } from './parser/metadata-parser-base';

/**
 * Base error class for indexer-related errors
 */
export class NonApplicableIndexer extends Error {}

/**
 * Base class for path indexers
 * @remarks
 * Indexers organize paths into different structures (layers, tools, etc.)
 */
export abstract class Indexer {
  /** The indexes being managed by this indexer */
  protected indexes: unknown;

  /**
   * Creates a new Indexer instance
   * @param indexes - The indexes to manage
   */
  constructor(indexes: unknown) {
    this.indexes = indexes;
  }

  /**
   * Sorts a path into the appropriate index
   * @param path - Path to sort
   * @throws Error if not implemented in subclass
   */
  abstract sortIn(path: Path): void;
}

/**
 * Indexer that organizes paths by travel type (extrusion vs travel moves)
 */
export class TravelTypeIndexer extends Indexer {
  /** Indexes containing arrays of paths for each travel type */
  declare protected indexes: Record<string, Path[]>;

  /**
   * Creates a new TravelTypeIndexer
   * @param indexes - Object containing arrays for travel and extrusion paths
   */
  constructor(indexes: Record<string, Path[]>) {
    super(indexes);
  }

  /**
   * Sorts a path into either extrusion or travel paths
   * @param path - Path to sort
   */
  sortIn(path: Path): void {
    if (path.travelType === PathType.Extrusion) {
      this.indexes.extrusion.push(path);
    } else {
      this.indexes.travel.push(path);
    }
  }
}

/**
 * Error thrown when attempting to index a non-planar path
 */
export class NonPlanarExtrusionError extends NonApplicableIndexer {
  constructor() {
    super('Non-planar extrusions cannot be indexed by layer');
  }
}

/**
 * Indexer that organizes paths into layers based on Z height
 */
export class LayersIndexer extends Indexer {
  /** Default tolerance for layer height differences */
  static readonly DEFAULT_TOLERANCE = 0.05;

  /** Array of layers being managed */
  declare protected indexes: Layer[];

  /** Tolerance for layer height differences */
  private tolerance: number;

  /**
   * Creates a new LayersIndexer
   * @param indexes - Array to store layers
   * @param tolerance - Height tolerance for layer detection (default: DEFAULT_TOLERANCE)
   */
  constructor(indexes: Layer[], tolerance: number = LayersIndexer.DEFAULT_TOLERANCE) {
    super(indexes);
    this.tolerance = tolerance;
  }

  private static hasNonPlanarVertex(vertices: number[], tolerance: number): boolean {
    for (let i = 5; i < vertices.length; i += 3) {
      if (Math.abs(vertices[i] - vertices[i - 3]) > tolerance) return true;
    }
    return false;
  }

  /**
   * Sorts a path into the appropriate layer
   * @param path - Path to sort
   * @throws NonPlanarPathError if path is non-planar
   */
  sortIn(path: Path): void {
    if (path.travelType === PathType.Extrusion && LayersIndexer.hasNonPlanarVertex(path.vertices, this.tolerance)) {
      throw new NonPlanarExtrusionError();
    }

    // new layers are only created when extruding
    if (path.travelType === PathType.Extrusion) {
      // A babystep moves the nozzle, not the programmed layer.
      const newZ = path.vertices[2] - path.babystepZ;
      const lastZ = this.lastLayer?.z;

      // either this is the first extrusion path
      // or this is an extrusion path that is higher than the last layer
      if (!this.lastLayer || newZ - lastZ > this.tolerance) {
        this.createLayerAt(newZ);
      }
    }

    if (this.lastLayer) {
      // record which layer the path landed in so the renderer can shade it by depth
      path.layerIndex = this.indexes.length - 1;
      this.lastLayer.paths.push(path);
    }
  }

  /**
   * Gets the last layer in the indexes
   * @returns The most recent layer
   */
  private get lastLayer(): Layer {
    return this.indexes[this.indexes.length - 1];
  }

  /**
   * Creates a new layer at the specified Z height
   * @param z - Z height for the new layer
   */
  private createLayerAt(z: number): void {
    const lastZ = this.lastLayer?.z || 0;
    const height = z - lastZ;
    this.indexes.push(new Layer(z, height));
  }
}

/**
 * Indexer that organizes paths by tool number
 */
export class ToolIndexer extends Indexer {
  /** 2D array of paths indexed by tool number */
  declare protected indexes: Path[][];

  /**
   * Creates a new ToolIndexer
   * @param indexes - 2D array to store paths by tool
   */
  constructor(indexes: Path[][]) {
    super(indexes);
  }

  /**
   * Sorts a path into the appropriate tool's path array
   * @param path - Path to sort
   */
  sortIn(path: Path): void {
    if (path.travelType === PathType.Extrusion) {
      this.indexes[path.tool] = this.indexes[path.tool] || [];
      this.indexes[path.tool].push(path);
    }
  }
}

/**
 * Indexer that organizes paths into layers using slicer metadata when available,
 * falling back to tolerance-based detection
 */
export class LayersMetadataIndexer extends Indexer {
  /** Default layer height used when metadata does not specify one */
  private static readonly DEFAULT_LAYER_HEIGHT = 0.2;

  /** Z tolerance (mm) used when matching a path to a metadata layer */
  private static readonly Z_MATCH_TOLERANCE = 0.01;

  /** Array of layers being managed */
  declare protected indexes: Layer[];

  /** Layer metadata from slicer comments */
  private layerMetadata: LayerMetadata[];

  /** Fallback tolerance indexer, writing into the same layer array */
  private fallbackIndexer: LayersIndexer;

  /** Current layer pointer for metadata-based indexing (paths arrive in Z order) */
  private currentMetadataLayerIndex = 0;

  /**
   * Which strategy owns the shared layer array, decided on the first path.
   * @remarks
   * Locked once because the two strategies disagree about what an array
   * position means: metadata mode requires position N to be metadata layer N,
   * while the fallback creates layers purely from observed Z jumps. Switching
   * midway would file paths into unrelated layers.
   */
  private useMetadata: boolean | null = null;

  /**
   * Creates a new LayersMetadataIndexer
   * @param indexes - Array to store layers
   * @param layerMetadata - Layer metadata from slicer comments
   * @param tolerance - Height tolerance for fallback detection
   */
  constructor(
    indexes: Layer[],
    layerMetadata: LayerMetadata[] = [],
    tolerance: number = LayersIndexer.DEFAULT_TOLERANCE
  ) {
    super(indexes);
    // undefined is handled by the parameter default; null is not typeable here.
    this.layerMetadata = layerMetadata;
    // The fallback shares the same layer array, so no copying/syncing is needed.
    this.fallbackIndexer = new LayersIndexer(indexes, tolerance);
  }

  /** Whether slicer-provided layer metadata is available */
  get hasMetadata(): boolean {
    return this.layerMetadata.length > 0;
  }

  /**
   * Replaces the layer metadata used for indexing.
   * @param layerMetadata - Layer metadata from slicer comments
   * @remarks
   * Must be set before paths are indexed to take effect: the strategy locks
   * on the first path (see `useMetadata`). A streaming parse re-sets the same
   * (growing) array each chunk, which keeps the layer pointer; swapping in a
   * different array rewinds the pointer so stale positions cannot leak.
   */
  setLayerMetadata(layerMetadata: LayerMetadata[]): void {
    const next = layerMetadata ?? [];
    if (next === this.layerMetadata) return;
    this.layerMetadata = next;
    this.currentMetadataLayerIndex = 0;
  }

  /**
   * Sorts a path into the appropriate layer using metadata or tolerance fallback
   * @param path - Path to sort
   * @throws NonPlanarPathError if path is non-planar (fallback mode only)
   */
  sortIn(path: Path): void {
    if (!this.useMetadata && this.hasMetadata) {
      this.useMetadata = true;
      this.adoptMetadataLayers();
    }
    if (this.useMetadata) {
      this.sortWithMetadata(path);
    } else {
      this.fallbackIndexer.sortIn(path);
    }
  }

  /**
   * Restates the layers the fallback created before the metadata arrived.
   * @remarks
   * A slicer states its layers in comments that come after its start G-code, so
   * the prime line is indexed before any of them have been read and its layer
   * is described by the move that made it rather than by the slicer. A start
   * G-code prints at one height, so there is only ever the one, and it is the
   * layer the first metadata entry describes -- the declared values replace the
   * observed ones, leaving the same layers a single-shot parse produces.
   */
  private adoptMetadataLayers(): void {
    for (let i = 0; i < this.indexes.length && i < this.layerMetadata.length; i++) {
      const metadata = this.layerMetadata[i];
      if (metadata.z !== undefined) this.indexes[i].z = metadata.z;
      if (metadata.height !== undefined) this.indexes[i].height = metadata.height;
    }
  }

  /** The most recent layer, or undefined when no layers exist yet */
  private get lastLayer(): Layer | undefined {
    return this.indexes[this.indexes.length - 1];
  }

  /**
   * Sorts a path into a layer using slicer metadata
   * @param path - Path to sort
   */
  private sortWithMetadata(path: Path): void {
    // Travel moves never open a new layer; attach them to the current one.
    if (path.travelType !== PathType.Extrusion) {
      if (this.lastLayer) {
        // record which layer the path landed in so the renderer can shade it by depth
        path.layerIndex = this.indexes.length - 1;
        this.lastLayer.paths.push(path);
      }
      return;
    }

    const pathZ = path.vertices[2] - path.babystepZ;
    const targetLayerIndex = this.findLayerIndexForZ(pathZ);

    if (targetLayerIndex < 0) {
      // Z sits above everything the metadata describes: keep it in the last
      // known layer, creating a bootstrap layer if none exist yet.
      if (this.indexes.length === 0) {
        this.indexes.push(new Layer(pathZ, LayersMetadataIndexer.DEFAULT_LAYER_HEIGHT));
      }
      path.layerIndex = this.indexes.length - 1;
      this.lastLayer!.paths.push(path);
      return;
    }

    this.ensureLayersUpTo(targetLayerIndex, pathZ);
    this.currentMetadataLayerIndex = targetLayerIndex;
    path.layerIndex = targetLayerIndex;
    this.indexes[targetLayerIndex].paths.push(path);
  }

  /**
   * Finds the metadata layer a path at the given Z belongs to.
   * @param pathZ - Z position of the path
   * @returns Layer index, or -1 when the Z is above all known layers
   */
  private findLayerIndexForZ(pathZ: number): number {
    for (let i = this.currentMetadataLayerIndex; i < this.layerMetadata.length; i++) {
      // Metadata without a Z is pinned by the first path filed into it, which
      // `ensureLayersUpTo` records as the layer's own Z. Reading that back is
      // what lets the search move on: matching purely on layer order would
      // return this same index for every later path, at any Z, because the
      // scan restarts from the pointer this entry is holding.
      const z = this.layerMetadata[i].z ?? this.indexes[i]?.z;
      // Nothing has landed here yet, so this path is what defines the layer.
      if (z === undefined) return i;
      if (pathZ <= z + LayersMetadataIndexer.Z_MATCH_TOLERANCE) return i;
    }
    return -1;
  }

  /**
   * Creates layers from metadata up to and including the target index.
   * @param targetIndex - Highest layer index that must exist
   * @param fallbackZ - Z to use when a layer's metadata omits it
   */
  private ensureLayersUpTo(targetIndex: number, fallbackZ: number): void {
    while (this.indexes.length <= targetIndex) {
      const metadata = this.layerMetadata[this.indexes.length];
      const z = metadata.z ?? fallbackZ;
      const height = metadata.height ?? LayersMetadataIndexer.DEFAULT_LAYER_HEIGHT;
      this.indexes.push(new Layer(z, height));
    }
  }
}
