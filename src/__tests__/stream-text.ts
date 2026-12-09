import { afterEach, describe, expect, test, vi } from 'vitest';
import { StreamTextDecoder } from '../helpers/stream-text';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('StreamTextDecoder', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('a string chunk passes through untouched', () => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode('G1 X10 Y10\n')).toEqual('G1 X10 Y10\n');
    expect(decoder.flush()).toEqual('');
  });

  test('a byte chunk is decoded as UTF-8', () => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode(bytes('G1 X10 Y10 ; 200°C\n'))).toEqual('G1 X10 Y10 ; 200°C\n');
  });

  test.each([
    ['an ArrayBuffer', (data: Uint8Array) => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)],
    ['a DataView', (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength)]
  ])('%s is decoded like a Uint8Array', (_name, wrap) => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode(wrap(bytes('G28\n')))).toEqual('G28\n');
  });

  test('a character cut by a chunk boundary is completed by the next chunk', () => {
    // '°' is two bytes in UTF-8 (0xC2 0xB0); the cut lands between them
    const data = bytes('; 200°C\n');
    const cut = data.indexOf(0xb0);
    const decoder = new StreamTextDecoder();

    const first = decoder.decode(data.subarray(0, cut));
    const second = decoder.decode(data.subarray(cut));

    expect(first).toEqual('; 200');
    expect(second).toEqual('°C\n');
  });

  test('a chunk holding only part of a character yields no text yet', () => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode(Uint8Array.of(0xc2))).toEqual('');
    expect(decoder.decode(Uint8Array.of(0xb0))).toEqual('°');
  });

  test('flush gives up on a character the stream ended in the middle of', () => {
    const decoder = new StreamTextDecoder();
    decoder.decode(Uint8Array.of(0xc2));

    expect(decoder.flush()).toEqual('�');
  });

  test('invalid bytes decode to replacement characters instead of throwing', () => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode(Uint8Array.of(0x47, 0xff, 0x31, 0x0a))).toEqual('G�1\n');
  });

  test('a chunk that is neither text nor bytes is skipped with one warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const decoder = new StreamTextDecoder();

    expect(decoder.decode({ gcode: 'G28' })).toEqual('');
    expect(decoder.decode(42)).toEqual('');
    expect(decoder.decode(null)).toEqual('');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('neither text nor bytes'));
  });

  test('the missing value of a finished stream is not warned about', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const decoder = new StreamTextDecoder();

    expect(decoder.decode(undefined)).toEqual('');

    expect(warn).not.toHaveBeenCalled();
  });

  test('text and byte chunks can alternate within one stream', () => {
    const decoder = new StreamTextDecoder();

    expect(decoder.decode('G28\n')).toEqual('G28\n');
    expect(decoder.decode(bytes('G1 X1\n'))).toEqual('G1 X1\n');
    expect(decoder.decode('G1 X2\n')).toEqual('G1 X2\n');
  });
});
