import { SceneManager, SceneManagerOptions } from './scene-manager';
import { GCodeCommand, Parser } from './parser/gcode-parser';
import { Interpreter } from './interpreter';
import { Job } from './job';
import { makeDroppable } from './extra/dom-utils';
import { StreamTextDecoder } from './helpers/stream-text';
import { splitChunk } from './helpers/split-chunk';

/** While streaming, how often (at most) the paths parsed so far are drawn. */
const LIVE_RENDER_INTERVAL_MS = 250;

/**
 * Preview-level options, merged into {@link GCodePreviewOptions}.
 */
type LibOptions = {
  minLayerThreshold?: number;
  /** Enable drag and drop file handling */
  droppable?: boolean;
  /**
   * Keep the parsed G-code source on `preview.parser.lines`.
   * @remarks
   * Off by default. Nothing in the library reads the source back, and holding
   * it costs several megabytes on a large file.
   */
  keepLines?: boolean;
  /**
   * How often, in milliseconds, the paths parsed so far are drawn while a
   * G-code stream is being read.
   * @remarks
   * Defaults to 250. Lower values grow the model more smoothly — 0 draws on
   * every chunk, effectively once per frame — but every draw adds a geometry
   * batch, so very low values cost draw calls on large files.
   */
  liveRenderInterval?: number;
  /**
   * Maximum deviation, in millimeters, between rendered G2/G3 arcs and the
   * true arc (default 0.05). Lower values produce smoother arcs at the cost
   * of more geometry; higher values trade smoothness for performance.
   */
  arcChordTolerance?: number;
};

/**
 * Options for configuring the G-code preview
 * @interface
 */
export type GCodePreviewOptions = LibOptions & SceneManagerOptions;

/**
 * Main G-code preview class that orchestrates rendering and parsing
 *
 * @example
 * ```typescript
 * import { GCodePreview } from 'gcode-preview';
 *
 * const preview = new GCodePreview({
 *   canvas: document.getElementById('canvas'),
 *   buildVolume: { x: 200, y: 200, z: 200 }
 * });
 *
 * // Use the sceneManager directly for most operations
 * preview.sceneManager.backgroundColor = '#000000';
 * preview.sceneManager.extrusionColor = '#00ff00';
 *
 * // Process G-code
 * preview.processGCode(gcodeString);
 * ```
 */
export class GCodePreview {
  /**
   * Called whenever parsed commands have been folded into the job.
   * @remarks
   * Holds a single callback: assigning it replaces any previous one. Wrap
   * multiple listeners in one function if several consumers need the signal.
   */
  onJobUpdated?: (job: Job) => void;
  /**
   * Called once a streamed G-code file has been read to the end.
   * @remarks
   * Holds a single callback: assigning it replaces any previous one.
   */
  onStreamEnd?: () => void;
  /** Job containing parsed G-code data */
  job: Job;
  /** The WebGL sceneManager instance for direct access to rendering properties */
  private _sceneManager: SceneManager | null;
  /** The G-code parser instance */
  private _parser: Parser | null;
  private readonly opts: GCodePreviewOptions;
  private removeDropListeners?: () => void;
  private streamGeneration = 0;

  private interpreter: Interpreter;

  /** The WebGL sceneManager instance for direct access to rendering properties */
  get sceneManager(): SceneManager {
    if (!this._sceneManager) {
      this._sceneManager = this.createSceneManager();
    }
    return this._sceneManager;
  }

  /** Builds a SceneManager for the current options and job. */
  private createSceneManager(): SceneManager {
    return new SceneManager(this.opts, this.job);
  }

  /** The G-code parser instance */
  get parser(): Parser {
    if (!this._parser) {
      this._parser = this.createParser();
    }
    return this._parser;
  }

  /** Builds a parser carrying the preview's parsing options. */
  private createParser(): Parser {
    return new Parser({ keepLines: this.opts.keepLines });
  }

  /**
   * Gets the total number of layers in the job
   * @returns Number of layers
   */
  get countLayers(): number {
    return this.job.countLayers;
  }

  /**
   * Creates a new GCodePreview instance
   * @param opts - Configuration options for the preview
   */
  constructor(opts: GCodePreviewOptions) {
    this.opts = opts;
    this.interpreter = new Interpreter({ arcChordTolerance: opts.arcChordTolerance });
    this._parser = this.createParser();
    this.job = new Job({
      minLayerThreshold: this.opts.minLayerThreshold,
      // a dimension the caller asked for is not derived from the moves
      extrusionWidth: this.opts.extrusionWidth,
      lineHeight: this.opts.lineHeight
    });
    this._sceneManager = this.createSceneManager();

    if (opts.droppable) this.removeDropListeners = makeDroppable(this);
  }

  /**
   * Clears the preview and resets the parser, sceneManager and job
   */
  clear(): void {
    this._parser = this.createParser();
    this.job = new Job({
      minLayerThreshold: this.opts.minLayerThreshold,
      // a dimension the caller asked for is not derived from the moves
      extrusionWidth: this.opts.extrusionWidth,
      lineHeight: this.opts.lineHeight
    });
    this.sceneManager.clear();
    this.sceneManager.job = this.job;
    this.sceneManager.render();
  }

  /**
   * Processes G-code and renders the preview
   * @param gcode - G-code string or array of lines
   * @returns Promise that resolves when the animated render has completed
   */
  processGCode(gcode: string | string[]): Promise<void> {
    // Parse the gcode using our managed parser
    const { commands, metadata } = this.parser.parseGCode(gcode);
    this.job.metadata = metadata;

    // Pass the parsed commands to the sceneManager
    this.executeCommands(commands);

    // Render the result
    return this.sceneManager.renderAnimated();
  }

  /**
   * Processes G-code using the sceneManager's built-in streaming method
   * @param gcode - G-code string or array of strings to process
   * @param options - Options for rendering: { render: boolean }
   * @remarks
   * Parses the G-code, executes commands, and renders the paths if `render` is true.
   */
  async processGCodeStream(
    gcode: string | string[] | ReadableStream,
    options: { render?: boolean } = { render: true }
  ): Promise<void> {
    if (gcode instanceof ReadableStream) {
      const isCurrent = this.streamGuard();
      await this.readStream(gcode, { render: options.render });
      // Rendering a superseded load can recreate a disposed scene.
      if (!isCurrent()) return;
    } else {
      const { commands, metadata } = this.parser.parseGCode(gcode);
      this.job.metadata = metadata;
      this.executeCommands(commands);
    }

    if (!this.job.isPlanar) {
      console.warn('Job is non-planar');
    }

    if (options.render) {
      // resolve only once the animated render has completed, so callers can
      // observe the moment the model is fully drawn
      await this.sceneManager.renderAnimated();
    }
  }

  // clear() replaces the job, but dispose() leaves it readable. Invalidate
  // pending work without holding the old scene alive or invoking its lazy getter.
  private streamGuard(): () => boolean {
    const job = this.job;
    const generation = this.streamGeneration;
    return () => this.job === job && this.streamGeneration === generation;
  }

  /**
   * Reads a stream of G-code to its end, folding it into the job as it arrives
   * @param stream - Stream of text chunks, or of bytes to decode as UTF-8
   * @param options - Options for rendering: { render: boolean }
   * @remarks
   * Fires {@link onStreamEnd} once the stream has been read to the end. Use
   * {@link processGCodeStream} to also get the final render.
   */
  async readStream(stream: ReadableStream, options: { render?: boolean } = {}): Promise<void> {
    const reader = stream.getReader();
    const decoder = new StreamTextDecoder();
    const isCurrent = this.streamGuard();
    let result;
    let tail = '';
    let size = 0;
    let lastDrawnAt = -Infinity;

    do {
      result = await reader.read();
      // The preview may have been cleared or disposed while the chunk was in flight.
      if (!isCurrent()) {
        await reader.cancel();
        return;
      }
      const text = decoder.decode(result.value);
      if (text === '') {
        // A chunk can legitimately carry no text: a TextDecoderStream emits ''
        // for one holding only part of a multi-byte character, and our own
        // decoder holds such bytes back the same way. Skip it and keep
        // reading; the loop only ends when the stream reports done.
        continue;
      }
      console.debug('reading from stream', Math.floor(text.length / 1024), 'kB');
      size += text.length;
      const split = splitChunk(tail, text);
      tail = split.tail;

      // Chunks complete nothing often: bytes arrive without a newline, or
      // splitChunk holds a comment run back. Parsing '' yields zero lines,
      // so skipping it just saves a no-op round through the parser.
      if (split.complete === '') continue;

      const { commands, metadata } = this.parser.parseGCode(split.complete);

      // forward metadata before executing: the layer indexer locks its
      // strategy on the first path it sees
      this.job.metadata = metadata;

      // we'll execute the commands immediately, for now
      this.executeCommands(commands);
      // onJobUpdated can also dispose the preview synchronously.
      if (!isCurrent()) {
        await reader.cancel();
        return;
      }

      // draw what has arrived so far, so the model grows on screen while the
      // stream is still coming in. Throttled: each call only builds the paths
      // that are not drawn yet, but a geometry batch per chunk would still
      // pile up draw calls
      if (
        options.render &&
        performance.now() - lastDrawnAt >= (this.opts.liveRenderInterval ?? LIVE_RENDER_INTERVAL_MS)
      ) {
        this.sceneManager.renderProgressive();
        lastDrawnAt = performance.now();
      }
    } while (!result.done);

    // bytes of a character the stream ended in the middle of belong to the
    // last line too
    tail += decoder.flush();

    // flush the leftover tail: a file whose last line has no trailing newline
    // still needs that final command parsed and executed
    if (tail !== '') {
      const { commands } = this.parser.parseGCode(tail);
      this.executeCommands(commands);
    }

    console.debug('total read from stream', Math.floor(size / 1024), 'kB');
    if (isCurrent()) this.onStreamEnd?.();
  }

  /**
   * Executes already-parsed commands into the current job, without rendering.
   * @param commands - Parsed G-code commands (e.g. from `parser.parseGCode(...).commands`)
   *
   * @remarks
   * Feeds the commands to the interpreter, which folds the resulting paths and
   * state changes into `job`, then fires {@link onJobUpdated}. Nothing is
   * drawn: call `sceneManager.render()` (or a processGCode variant) to see the
   * result.
   *
   * Safe to call repeatedly: each call resumes the job's in-progress path
   * before executing and finishes it after, so commands delivered across many
   * calls accumulate into the job exactly as one big call would. This is how
   * the streaming path executes each chunk, and it lets external tools (such
   * as debuggers) step through a file command by command.
   */
  executeCommands(commands: GCodeCommand[]): void {
    this.interpreter.execute(commands, this.job);
    this.onJobUpdated?.(this.job);
  }

  /**
   * Disposes of all resources and cleans up
   */
  dispose(): void {
    this.streamGeneration++;
    this.removeDropListeners?.();
    this.removeDropListeners = undefined;
    // Dispose sceneManager (heaviest resource user)
    this._sceneManager?.dispose();
    this._sceneManager = null;
  }
}

/**
 * Main exports for the G-code preview module
 * @remarks
 * This class provides a simple interface for rendering G-code previews.
 * Most properties and methods are available through the `sceneManager` property.
 */
export { SceneManager, GCodeCommand, Parser, Job };
export type { SceneManagerOptions };
