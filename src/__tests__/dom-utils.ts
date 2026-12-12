import { describe, it, expect, vi } from 'vitest';
import { makeDroppable } from '../extra/dom-utils';
import { GCodePreview } from '../gcode-preview';
import { SceneManager } from '../scene-manager';

// Exercise the preview lifecycle and file streaming without creating a WebGL context.
vi.mock('../scene-manager', () => ({
  SceneManager: vi.fn(function ({ canvas }: { canvas: HTMLCanvasElement }) {
    return {
      canvas,
      clear: vi.fn(),
      render: vi.fn(),
      renderProgressive: vi.fn(),
      renderAnimated: vi.fn(),
      dispose: vi.fn()
    };
  })
}));

// The real GCodePreview needs WebGL; the drop handling only touches the
// canvas, the job counters and the two methods stubbed here.
function makePreview() {
  const canvas = document.createElement('canvas');
  const received: string[] = [];
  const stub = {
    sceneManager: { canvas, endLayer: 0 },
    job: { layers: [{}, {}, {}], paths: [{}, {}] },
    clear: vi.fn(),
    processGCodeStream: vi.fn(async (stream: ReadableStream<string>) => {
      for await (const chunk of stream) received.push(chunk);
    })
  };
  makeDroppable(stub as unknown as GCodePreview);
  return { canvas, received, stub };
}

// happy-dom has no DragEvent; a plain Event with a dataTransfer property
// bolted on walks and quacks the same for these listeners.
function dragEvent(type: string, dataTransfer?: { files: File[]; dropEffect?: string }): Event {
  const evt = new Event(type);
  if (dataTransfer) Object.assign(evt, { dataTransfer });
  vi.spyOn(evt, 'preventDefault');
  return evt;
}

describe('makeDroppable', () => {
  it('marks the canvas and requests a copy cursor while dragging over', () => {
    const { canvas } = makePreview();
    const dataTransfer = { files: [], dropEffect: 'none' };

    const evt = dragEvent('dragover', dataTransfer);
    canvas.dispatchEvent(evt);

    expect(evt.preventDefault).toHaveBeenCalled();
    expect(dataTransfer.dropEffect).toBe('copy');
    expect(canvas.classList.contains('dragging')).toBe(true);
  });

  it('still marks the canvas when the dragover has no dataTransfer', () => {
    const { canvas } = makePreview();

    canvas.dispatchEvent(dragEvent('dragover'));

    expect(canvas.classList.contains('dragging')).toBe(true);
  });

  it('unmarks the canvas when the drag leaves', () => {
    const { canvas } = makePreview();
    canvas.dispatchEvent(dragEvent('dragover'));

    const evt = dragEvent('dragleave');
    canvas.dispatchEvent(evt);

    expect(evt.preventDefault).toHaveBeenCalled();
    expect(canvas.classList.contains('dragging')).toBe(false);
  });

  it('clears the preview, streams the dropped file and announces the update', async () => {
    const { canvas, received, stub } = makePreview();
    canvas.dispatchEvent(dragEvent('dragover'));
    const file = new File(['G1 X1 Y1\nG1 X2 Y2'], 'benchy.gcode');
    const update = new Promise<CustomEvent>((resolve) => {
      canvas.addEventListener('update', (evt) => resolve(evt as CustomEvent), { once: true });
    });

    canvas.dispatchEvent(dragEvent('drop', { files: [file] }));

    const evt = await update;
    expect(canvas.classList.contains('dragging')).toBe(false);
    expect(stub.clear).toHaveBeenCalledOnce();
    expect(received.join('')).toBe('G1 X1 Y1\nG1 X2 Y2');
    expect(stub.sceneManager.endLayer).toBe(3);
    expect(evt.detail).toEqual({ filename: 'benchy.gcode', size: file.size, layers: 3, paths: 2 });
  });

  it('leaves the scene alone when the drop carries no file', async () => {
    // Regression: dropping anything without a file (plain text, or an empty
    // file list) cleared the scene anyway and then crashed on
    // undefined.stream() in the async listener — an unhandled rejection.
    const { canvas, stub } = makePreview();
    canvas.dispatchEvent(dragEvent('dragover'));

    canvas.dispatchEvent(dragEvent('drop', { files: [] }));
    canvas.dispatchEvent(dragEvent('drop'));
    await vi.waitFor(() => expect(canvas.classList.contains('dragging')).toBe(false));

    expect(stub.clear).not.toHaveBeenCalled();
    expect(stub.processGCodeStream).not.toHaveBeenCalled();
  });

  it('does not announce a file whose load was superseded by clear()', async () => {
    const { canvas, stub } = makePreview();
    const onUpdate = vi.fn();
    canvas.addEventListener('update', onUpdate);
    stub.processGCodeStream.mockImplementationOnce(async () => {
      // a second drop calls clear(), which swaps in a replacement job
      stub.job = { layers: [{}], paths: [{}] } as typeof stub.job;
    });

    canvas.dispatchEvent(dragEvent('drop', { files: [new File(['G1 X1'], 'a.gcode')] }));
    await vi.waitFor(() => expect(stub.processGCodeStream).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onUpdate).not.toHaveBeenCalled();
    expect(stub.sceneManager.endLayer).toBe(0);
  });
});

describe('droppable preview lifecycle', () => {
  it('releases the canvas and leaves subsequent drops to the next preview', async () => {
    const canvas = document.createElement('canvas');
    const original = new GCodePreview({ canvas, droppable: true });
    const clear = vi.spyOn(original, 'clear');
    canvas.dispatchEvent(dragEvent('dragover'));
    original.dispose();
    original.dispose();

    expect(canvas.classList.contains('dragging')).toBe(false);
    for (const type of ['dragover', 'dragleave', 'drop']) {
      const evt = dragEvent(type);
      canvas.dispatchEvent(evt);
      expect(evt.preventDefault).not.toHaveBeenCalled();
    }

    const replacement = new GCodePreview({ canvas, droppable: true });
    const receive = vi.spyOn(replacement, 'processGCodeStream');
    const update = vi.fn();
    canvas.addEventListener('update', update);
    canvas.dispatchEvent(dragEvent('drop', { files: [new File(['G1 X1\n'], 'new.gcode')] }));
    await receive.mock.results[0].value;

    expect(clear).not.toHaveBeenCalled();
    expect(receive).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
    replacement.dispose();
  });

  it.each(['pending read', 'onJobUpdated', 'final unterminated line', 'onStreamEnd'])(
    'does not recreate the scene or publish a stale update after disposal during %s',
    async (when) => {
      const canvas = document.createElement('canvas');
      const preview = new GCodePreview({ canvas, droppable: true });
      const created = vi.mocked(SceneManager).mock.calls.length;
      const receive = vi.spyOn(preview, 'processGCodeStream');
      const update = vi.fn();
      canvas.addEventListener('update', update);
      const dispose = () => preview.dispose();
      if (when === 'onJobUpdated' || when === 'final unterminated line') preview.onJobUpdated = dispose;
      preview.onStreamEnd = vi.fn(when === 'onStreamEnd' ? dispose : undefined);

      const text = when === 'final unterminated line' ? 'G1 X1' : 'G1 X1\n';
      canvas.dispatchEvent(dragEvent('drop', { files: [new File([text], 'old.gcode')] }));
      if (when === 'pending read') preview.dispose();
      await receive.mock.results[0].value;

      expect(preview.onStreamEnd).toHaveBeenCalledTimes(when === 'onStreamEnd' ? 1 : 0);
      expect(SceneManager).toHaveBeenCalledTimes(created);
      expect(update).not.toHaveBeenCalled();
    }
  );
});
