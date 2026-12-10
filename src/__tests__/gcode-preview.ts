import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GCodePreview } from '../gcode-preview';
import { SceneManager } from '../scene-manager';
import { Parser } from '../parser/gcode-parser';
import { Job } from '../job';
import { Interpreter } from '../interpreter';
import { makeDroppable } from '../extra/dom-utils';

// Mock the dependencies
vi.mock('../scene-manager');
vi.mock('../parser/gcode-parser');
vi.mock('../job');
vi.mock('../interpreter');
vi.mock('../extra/dom-utils');

describe('GCodePreview', () => {
  let mockCanvas: HTMLCanvasElement;
  let preview: GCodePreview;
  let mockSceneManager: ReturnType<typeof vi.fn>;
  let mockJob: ReturnType<typeof vi.fn>;
  let mockInterpreter: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Create mock canvas
    mockCanvas = document.createElement('canvas');

    // Setup mock instances
    mockJob = {
      layers: ['layer1', 'layer2'],
      countLayers: 2,
      isPlanar: true
    };

    mockInterpreter = {
      execute: vi.fn()
    };

    mockSceneManager = {
      backgroundColor: '#ffffff',
      extrusionColor: '#ff0000',
      startLayer: 1,
      endLayer: 10,
      clear: vi.fn(),
      resize: vi.fn(),
      processGCode: vi.fn().mockResolvedValue(undefined),
      render: vi.fn(),
      renderAnimated: vi.fn().mockResolvedValue(undefined),
      renderProgressive: vi.fn(),
      dispose: vi.fn()
    };

    // Setup mocks
    // vitest v4 requires function keyword (not arrow functions) in mockImplementation
    // for mocked constructors — arrow functions cannot be called with `new`.
    vi.mocked(Job).mockImplementation(function () {
      return mockJob;
    } as never);
    vi.mocked(Interpreter).mockImplementation(function () {
      return mockInterpreter;
    } as never);
    vi.mocked(SceneManager).mockImplementation(function () {
      return mockSceneManager;
    } as never);
    vi.mocked(Parser).mockImplementation(function () {
      return {
        parseGCode: vi.fn().mockReturnValue({
          commands: ['G0 X0 Y0', 'G1 X10 Y10']
        }),
        metadata: { thumbnails: {} }
      };
    } as never);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create a new instance with provided options', () => {
      const options = { canvas: mockCanvas };
      preview = new GCodePreview(options);

      expect(Job).toHaveBeenCalledWith({ minLayerThreshold: undefined });
      expect(Interpreter).toHaveBeenCalled();
      expect(SceneManager).toHaveBeenCalledWith(options, mockJob);
      expect(Parser).toHaveBeenCalled();
      expect(preview).toBeInstanceOf(GCodePreview);
    });

    it('passes arcChordTolerance to the interpreter', () => {
      preview = new GCodePreview({ canvas: mockCanvas, arcChordTolerance: 0.01 });

      expect(Interpreter).toHaveBeenCalledWith({ arcChordTolerance: 0.01 });
    });

    it('should expose renderer, parser, and job as public properties', () => {
      const options = { canvas: mockCanvas };
      preview = new GCodePreview(options);

      expect(preview.sceneManager).toBe(mockSceneManager);
      expect(preview.parser).toBeDefined();
      expect(preview.parser).toHaveProperty('parseGCode');
      expect(preview.job).toBe(mockJob);
    });

    it('should initialize droppable when droppable option is true', () => {
      const options = { canvas: mockCanvas, droppable: true };
      preview = new GCodePreview(options);

      expect(makeDroppable).toHaveBeenCalledWith(preview);
    });

    it('should not initialize droppable when droppable option is false', () => {
      const options = { canvas: mockCanvas, droppable: false };
      preview = new GCodePreview(options);

      expect(makeDroppable).not.toHaveBeenCalled();
    });

    it('should initialize with minLayerThreshold when provided', () => {
      const options = { canvas: mockCanvas, minLayerThreshold: 0.5 };
      preview = new GCodePreview(options);

      expect(Job).toHaveBeenCalledWith({ minLayerThreshold: 0.5 });
    });
  });

  describe('methods', () => {
    beforeEach(() => {
      preview = new GCodePreview({ canvas: mockCanvas });
    });

    describe('clear', () => {
      it('should clear renderer', () => {
        const originalParser = preview.parser;
        preview.clear();

        expect(mockSceneManager.clear).toHaveBeenCalled();
        expect(preview.parser).not.toBe(originalParser);
        expect(Parser).toHaveBeenCalledTimes(2); // Once in constructor, once in clear
        expect(Job).toHaveBeenCalledTimes(2); // Once in constructor, once in clear
      });
    });

    describe('processGCode', () => {
      it('should parse gcode and execute commands', () => {
        const gcode = 'G0 X0 Y0\nG1 X10 Y10';
        preview.processGCode(gcode);

        expect(preview.parser.parseGCode).toHaveBeenCalledWith(gcode);
        expect(mockInterpreter.execute).toHaveBeenCalledWith(['G0 X0 Y0', 'G1 X10 Y10'], mockJob);
        expect(mockSceneManager.renderAnimated).toHaveBeenCalled();
      });

      it('should handle array of gcode lines', () => {
        const gcode = ['G0 X0 Y0', 'G1 X10 Y10'];
        preview.processGCode(gcode);

        expect(preview.parser.parseGCode).toHaveBeenCalledWith(gcode);
        expect(mockInterpreter.execute).toHaveBeenCalled();
        expect(mockSceneManager.renderAnimated).toHaveBeenCalled();
      });

      it('should resolve only after the animated render has completed', async () => {
        let renderDone = false;
        mockSceneManager.renderAnimated.mockImplementation(() =>
          Promise.resolve().then(() => {
            renderDone = true;
          })
        );

        await preview.processGCode('G0 X0 Y0');

        expect(renderDone).toBe(true);
      });
    });

    describe('executeCommands', () => {
      it('is publicly callable and executes the commands into the current job', () => {
        const commands = ['G0 X0 Y0', 'G1 X10 Y10'] as unknown as Parameters<GCodePreview['executeCommands']>[0];

        preview.executeCommands(commands);

        expect(mockInterpreter.execute).toHaveBeenCalledWith(commands, mockJob);
        expect(mockSceneManager.render).not.toHaveBeenCalled();
        expect(mockSceneManager.renderAnimated).not.toHaveBeenCalled();
      });

      it('feeds the same job on every call and announces each update', () => {
        // the accumulation itself (resume/finish around each batch) is pinned
        // with real objects in ingestion-equivalence.ts; here we pin that the
        // preview always hands the interpreter its one current job
        const onJobUpdated = vi.fn();
        preview.onJobUpdated = onJobUpdated;

        preview.executeCommands([]);
        preview.executeCommands([]);

        expect(mockInterpreter.execute).toHaveBeenNthCalledWith(1, [], mockJob);
        expect(mockInterpreter.execute).toHaveBeenNthCalledWith(2, [], mockJob);
        expect(onJobUpdated).toHaveBeenCalledTimes(2);
        expect(onJobUpdated).toHaveBeenCalledWith(mockJob);
      });
    });

    describe('processGCodeStream', () => {
      it('should parse and execute gcode with default render option', async () => {
        const gcode = 'G0 X0 Y0';
        await preview.processGCodeStream(gcode);

        expect(preview.parser.parseGCode).toHaveBeenCalledWith(gcode);
        expect(mockInterpreter.execute).toHaveBeenCalled();
        expect(mockSceneManager.renderAnimated).toHaveBeenCalled();
      });

      it('should not render when render option is false', async () => {
        const gcode = 'G0 X0 Y0';
        await preview.processGCodeStream(gcode, { render: false });

        expect(preview.parser.parseGCode).toHaveBeenCalledWith(gcode);
        expect(mockInterpreter.execute).toHaveBeenCalled();
        expect(mockSceneManager.renderAnimated).not.toHaveBeenCalled();
      });

      it('should resolve only after the animated render has completed', async () => {
        let renderDone = false;
        mockSceneManager.renderAnimated.mockImplementation(() =>
          Promise.resolve().then(() => {
            renderDone = true;
          })
        );

        await preview.processGCodeStream('G0 X0 Y0');

        expect(renderDone).toBe(true);
      });

      it('does not render the replacement job when clear() supersedes a streaming load', async () => {
        const stream = new ReadableStream({ start() {} });
        vi.spyOn(preview, 'readStream').mockImplementation(async () => {
          vi.mocked(Job).mockImplementationOnce(function () {
            return { ...mockJob };
          } as never);
          preview.clear();
        });
        mockSceneManager.renderAnimated.mockClear();

        await preview.processGCodeStream(stream);

        expect(mockSceneManager.renderAnimated).not.toHaveBeenCalled();
      });

      it('should handle ReadableStream', async () => {
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue('G0 X0 Y0\n');
            controller.enqueue('G1 X10 Y10\n');
            controller.close();
          }
        });

        // Mock the readStream method
        const readStreamSpy = vi.spyOn(preview, 'readStream').mockResolvedValue(undefined);

        await preview.processGCodeStream(stream);

        expect(readStreamSpy).toHaveBeenCalledWith(stream, { render: true });
      });

      const makeStream = (chunks: string[]) =>
        new ReadableStream({
          start(controller) {
            chunks.forEach((chunk) => controller.enqueue(chunk));
            controller.close();
          }
        });

      it('should draw progressively while reading a stream', async () => {
        // advance the clock past the throttle interval on every call
        let now = 0;
        const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000));

        await preview.processGCodeStream(makeStream(['G0 X0 Y0\n', 'G1 X10 Y10\n', 'G1 X20 Y20\n']));

        expect(mockSceneManager.renderProgressive).toHaveBeenCalledTimes(3);
        expect(mockSceneManager.renderAnimated).toHaveBeenCalled();
        nowSpy.mockRestore();
      });

      it('should throttle progressive draws to the render interval', async () => {
        // the clock never advances, so only the first chunk triggers a draw
        const nowSpy = vi.spyOn(performance, 'now').mockReturnValue(0);

        await preview.processGCodeStream(makeStream(['G0 X0 Y0\n', 'G1 X10 Y10\n', 'G1 X20 Y20\n']));

        expect(mockSceneManager.renderProgressive).toHaveBeenCalledTimes(1);
        nowSpy.mockRestore();
      });

      it('should draw on every chunk when liveRenderInterval is 0', async () => {
        // the clock never advances, so only the interval of 0 lets every chunk draw
        const nowSpy = vi.spyOn(performance, 'now').mockReturnValue(0);
        preview = new GCodePreview({ canvas: mockCanvas, liveRenderInterval: 0 });

        await preview.processGCodeStream(makeStream(['G0 X0 Y0\n', 'G1 X10 Y10\n', 'G1 X20 Y20\n']));

        expect(mockSceneManager.renderProgressive).toHaveBeenCalledTimes(3);
        nowSpy.mockRestore();
      });

      it('should not draw progressively when render is false', async () => {
        await preview.processGCodeStream(makeStream(['G0 X0 Y0\n']), { render: false });

        expect(mockSceneManager.renderProgressive).not.toHaveBeenCalled();
      });
    });

    describe('dispose', () => {
      it('should dispose renderer', () => {
        preview.dispose();
        expect(mockSceneManager.dispose).toHaveBeenCalled();
      });
    });
  });

  describe('lazy getters', () => {
    it('should lazily initialize renderer when accessed', () => {
      // Create preview without triggering renderer creation in constructor
      const options = { canvas: mockCanvas };
      // Clear mocks from constructor
      vi.clearAllMocks();

      // Create new preview instance with manual property assignment to test lazy loading
      const lazyPreview = Object.create(GCodePreview.prototype);
      lazyPreview.opts = options;
      lazyPreview.job = mockJob;
      lazyPreview._sceneManager = null;

      // Access renderer getter
      const renderer = lazyPreview.sceneManager;

      expect(SceneManager).toHaveBeenCalledWith(options, mockJob);
      expect(renderer).toBe(mockSceneManager);
    });

    it('should lazily initialize parser when accessed', () => {
      // Create preview without triggering parser creation in constructor
      const options = { canvas: mockCanvas };
      vi.clearAllMocks();

      // Create new preview instance with manual property assignment to test lazy loading
      const lazyPreview = Object.create(GCodePreview.prototype);
      lazyPreview.opts = options;
      lazyPreview._parser = null;

      // Access parser getter
      const parser = lazyPreview.parser;

      expect(Parser).toHaveBeenCalled();
      expect(parser).toBeDefined();
    });

    it('should return countLayers from job', () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      expect(preview.countLayers).toBe(2);
    });
  });

  describe('processGCodeStream with non-planar job', () => {
    it('should warn when job is non-planar', async () => {
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      preview = new GCodePreview({ canvas: mockCanvas });

      // Make job non-planar
      mockJob.isPlanar = false;

      const gcode = 'G0 X0 Y0';
      await preview.processGCodeStream(gcode);

      expect(consoleWarnSpy).toHaveBeenCalledWith('Job is non-planar');
      consoleWarnSpy.mockRestore();
    });
  });

  describe('readStream method', () => {
    it('should process stream data correctly', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });

      const chunks = ['G0 X0 Y0\nG1 X10', ' Y10\nG1 X20 Y20\n'];
      const stream = new ReadableStream({
        start(controller) {
          chunks.forEach((chunk) => controller.enqueue(chunk));
          controller.close();
        }
      });

      const consoleDebugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});

      await preview.readStream(stream);

      // Should have parsed the complete lines
      expect(preview.parser.parseGCode).toHaveBeenCalled();
      expect(mockInterpreter.execute).toHaveBeenCalled();
      expect(consoleDebugSpy).toHaveBeenCalledWith(
        expect.stringContaining('reading from stream'),
        expect.any(Number),
        'kB'
      );
      expect(consoleDebugSpy).toHaveBeenCalledWith(
        expect.stringContaining('total read from stream'),
        expect.any(Number),
        'kB'
      );

      consoleDebugSpy.mockRestore();
    });

    it('should handle empty stream chunks', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      const onStreamEnd = vi.fn();
      preview.onStreamEnd = onStreamEnd;

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue('');
          controller.close();
        }
      });

      await preview.readStream(stream);

      // An empty chunk is skipped, not treated as end-of-stream: there is
      // nothing to parse, but the stream still finishes normally
      expect(preview.parser.parseGCode).not.toHaveBeenCalled();
      expect(onStreamEnd).toHaveBeenCalledTimes(1);
    });

    it('should process every chunk after an empty mid-stream chunk', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      const onStreamEnd = vi.fn();
      preview.onStreamEnd = onStreamEnd;

      const stream = new ReadableStream({
        start(controller) {
          // TextDecoderStream can emit '' for a chunk holding only a partial
          // multi-byte sequence; it must not truncate the rest of the stream
          controller.enqueue('G1 X0 Y0\n');
          controller.enqueue('');
          controller.enqueue('G1 X10 Y10\n');
          controller.close();
        }
      });

      await preview.readStream(stream);

      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      // complete chunks keep their terminating newline; the parser reads a
      // newline as ending a line, never as starting an empty one
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(1, 'G1 X0 Y0\n');
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(2, 'G1 X10 Y10\n');
      expect(mockInterpreter.execute).toHaveBeenCalledTimes(2);
      expect(onStreamEnd).toHaveBeenCalledTimes(1);
    });

    it('should decode a stream of bytes, as fetch and File deliver it (#506)', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      const onStreamEnd = vi.fn();
      preview.onStreamEnd = onStreamEnd;
      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('G0 X0 Y0\nG1 X10'));
          controller.enqueue(encoder.encode(' Y10\nG1 X20 Y20\n'));
          controller.close();
        }
      });

      await preview.readStream(stream);

      // the same calls a stream of these chunks as strings produces
      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(1, 'G0 X0 Y0\n');
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(2, 'G1 X10 Y10\nG1 X20 Y20\n');
      expect(mockInterpreter.execute).toHaveBeenCalledTimes(2);
      expect(onStreamEnd).toHaveBeenCalledTimes(1);
    });

    it('should parse the last line of a byte stream that ends mid-character', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('G1 X10 Y10\nG1 X20 ; '));
          // the first byte of a two-byte character, and then the stream ends
          controller.enqueue(Uint8Array.of(0xc2));
          controller.close();
        }
      });

      await preview.readStream(stream);

      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(1, 'G1 X10 Y10\n');
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(2, 'G1 X20 ; \uFFFD');
    });

    it('should warn once and carry on when a chunk is neither text nor bytes', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      const onStreamEnd = vi.fn();
      preview.onStreamEnd = onStreamEnd;
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue('G1 X0 Y0\n');
          controller.enqueue({ line: 'G1 X5 Y5' });
          controller.enqueue(42);
          controller.enqueue('G1 X10 Y10\n');
          controller.close();
        }
      });

      await preview.readStream(stream);

      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(1, 'G1 X0 Y0\n');
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(2, 'G1 X10 Y10\n');
      expect(onStreamEnd).toHaveBeenCalledTimes(1);

      consoleWarnSpy.mockRestore();
    });

    it('should handle stream with tail data', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });

      const stream = new ReadableStream({
        start(controller) {
          // Data without ending newline
          controller.enqueue('G0 X0 Y0\nG1 X10 Y10');
          controller.enqueue('\nG1 X20 Y20\n');
          controller.close();
        }
      });

      await preview.readStream(stream);

      // Should process all complete lines
      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      expect(mockInterpreter.execute).toHaveBeenCalledTimes(2);
    });

    it('should flush and parse the tail when the last chunk has no trailing newline', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue('G0 X0 Y0\n');
          controller.enqueue('G1 X10 Y10');
          controller.close();
        }
      });

      await preview.readStream(stream);

      // chunk 2 has no newline, so it completes nothing and is skipped rather
      // than parsed; the leftover tail is flushed after the stream ends
      expect(preview.parser.parseGCode).toHaveBeenCalledTimes(2);
      expect(preview.parser.parseGCode).toHaveBeenNthCalledWith(1, 'G0 X0 Y0\n');
      expect(preview.parser.parseGCode).toHaveBeenLastCalledWith('G1 X10 Y10');
      expect(mockInterpreter.execute).toHaveBeenCalledTimes(2);
    });

    it('cancels the stream when clear() replaces the job mid-stream', async () => {
      preview = new GCodePreview({ canvas: mockCanvas });
      const onStreamEnd = vi.fn();
      preview.onStreamEnd = onStreamEnd;

      let controller!: ReadableStreamDefaultController<string>;
      let cancelled = false;
      const stream = new ReadableStream<string>({
        start(streamController) {
          controller = streamController;
          controller.enqueue('G0 X0 Y0\n');
        },
        cancel() {
          cancelled = true;
        }
      });

      let firstChunkProcessed!: () => void;
      const firstChunk = new Promise<void>((resolve) => (firstChunkProcessed = resolve));
      preview.onJobUpdated = () => firstChunkProcessed();

      const consoleDebugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
      const reading = preview.readStream(stream);
      await firstChunk;
      const oldParseGCode = preview.parser.parseGCode;

      // clear() builds a fresh Job; the shared mock would hand back the same
      // object, which would hide the identity change the fix relies on
      vi.mocked(Job).mockImplementationOnce(function () {
        return { ...mockJob };
      } as never);
      preview.clear();

      // simulate a delayed chunk from the old stream arriving after clear()
      controller.enqueue('G1 X999 E1\n');
      await reading;

      // only the pre-clear chunk was parsed and executed; the delayed chunk
      // was dropped and the old reader cancelled without signalling stream end
      expect(oldParseGCode).toHaveBeenCalledTimes(1);
      expect(preview.parser.parseGCode).not.toHaveBeenCalled();
      expect(mockInterpreter.execute).toHaveBeenCalledTimes(1);
      expect(cancelled).toBe(true);
      expect(onStreamEnd).not.toHaveBeenCalled();

      consoleDebugSpy.mockRestore();
    });
  });

  describe('direct renderer access', () => {
    it('should allow direct access to renderer properties', () => {
      preview = new GCodePreview({ canvas: mockCanvas });

      // Add more properties to mock to test advanced access
      mockSceneManager.buildVolume = { x: 200, y: 200, z: 200 };
      mockSceneManager.travelColor = '#00ff00';
      mockSceneManager.renderTubes = true;

      expect(preview.sceneManager.buildVolume).toEqual({ x: 200, y: 200, z: 200 });
      expect(preview.sceneManager.travelColor).toBe('#00ff00');
      expect(preview.sceneManager.renderTubes).toBe(true);
    });
  });
});
