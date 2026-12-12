import { GCodePreview } from '../gcode-preview.js';

/**
 * Enables drag and drop handling for G-code files.
 * @returns A function that detaches the handlers and suppresses pending updates.
 */
export function makeDroppable(previewInstance: GCodePreview): () => void {
  const element = previewInstance.sceneManager.canvas;
  const controller = new AbortController();
  const { signal } = controller;

  function onDragOver(evt: DragEvent) {
    evt.preventDefault();
    if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'copy';
    element.classList.add('dragging');
  }

  function onDragLeave(evt: DragEvent) {
    evt.preventDefault();
    element.classList.remove('dragging');
  }

  async function onDrop(evt: DragEvent) {
    evt.preventDefault();
    element.classList.remove('dragging');
    const files: FileList | [] = evt.dataTransfer?.files ?? [];
    const file = files[0];
    if (!file) return;

    previewInstance.clear(); // TODO: remove?

    await readFile(previewInstance, file, signal);
  }

  element.addEventListener('dragover', onDragOver, { signal });
  element.addEventListener('dragleave', onDragLeave, { signal });
  element.addEventListener('drop', onDrop, { signal });
  return () => {
    controller.abort();
    element.classList.remove('dragging');
  };
}

/**
 * Reads and processes G-code from a File object
 * @param preview - Preview accepting the file
 * @param file - File object containing G-code data
 * @param signal - Aborted when drop handling is detached
 * @returns Promise that resolves when file processing is complete
 * @emits update - Custom event with file metadata when file ends
 */
async function readFile(preview: GCodePreview, file: File, signal: AbortSignal): Promise<void> {
  const job = preview.job;
  await preview.processGCodeStream(file.stream().pipeThrough(new TextDecoderStream()));
  // Accessing the scene after disposal would recreate it. A second drop
  // also supersedes this one, so never label the new job with the old filename.
  if (signal.aborted || preview.job !== job) return;
  // preview.processGCode ( await file.text() )
  preview.sceneManager.endLayer = preview.job.layers.length;

  // dispatch a custom event to notify that the file has been loaded
  const event = new CustomEvent('update', {
    detail: {
      filename: file.name,
      size: file.size,
      layers: preview.job.layers.length,
      paths: preview.job.paths.length
    }
  });
  preview.sceneManager.canvas.dispatchEvent(event);
}
