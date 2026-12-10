/**
 * Turns the chunks read from a G-code stream into text.
 *
 * @remarks
 * A stream hands over whatever its source produces. `fetch()`'s
 * `response.body` and `file.stream()` produce bytes; the same stream piped
 * through a `TextDecoderStream` produces strings. Everything downstream of the
 * reader works on text, so this is the one place that tells the two apart:
 * strings pass through untouched and bytes are decoded as UTF-8.
 *
 * Decoding is stateful. A chunk ends wherever the bytes ran out, which can be
 * in the middle of a multi-byte character; the unfinished bytes are held and
 * completed by the next chunk, so one instance must see every chunk of a
 * stream, in order.
 */
export class StreamTextDecoder {
  /** Created on the first byte chunk: a stream of strings never needs one */
  private decoder: TextDecoder | undefined;
  private warned = false;

  /**
   * Converts one chunk to text
   * @param chunk - A value read from the stream
   * @returns The chunk's text. Empty when the chunk completes no character,
   * or is neither text nor bytes.
   * @remarks
   * A chunk that is neither is skipped rather than thrown on, like a bad line
   * in a file would be, but not silently: the first one logs a warning, since
   * a stream of the wrong kind otherwise reads as an empty file.
   */
  decode(chunk: unknown): string {
    if (typeof chunk === 'string') return chunk;

    if (chunk instanceof ArrayBuffer || ArrayBuffer.isView(chunk)) {
      this.decoder ??= new TextDecoder();
      return this.decoder.decode(chunk, { stream: true });
    }

    // a finished stream reports no value; that is not a chunk of the wrong kind
    if (chunk !== undefined && !this.warned) {
      this.warned = true;
      console.warn('gcode-preview: skipped a stream chunk that is neither text nor bytes');
    }
    return '';
  }

  /**
   * Ends the stream
   * @returns The text for any bytes still held, which is a replacement
   * character when the stream stopped in the middle of one
   */
  flush(): string {
    return this.decoder?.decode() ?? '';
  }
}
