import { test, expect, describe } from 'vitest';
import { Path, PathType } from '../path';
import { ExtrusionGeometry } from '../extrusion-geometry';

test('.addPoint adds a point to the vertices', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  path.addPoint(1, 2, 3);

  expect(path.vertices).not.toBeNull();
  expect(path.vertices.length).toEqual(3);
});

test('.addPoint adds points at the end of vertices', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  path.addPoint(0, 0, 0);
  path.addPoint(1, 2, 3);
  path.addPoint(5, 6, 7);

  expect(path.vertices).not.toBeNull();
  expect(path.vertices.length).toEqual(9);
  expect(path.vertices[6]).toEqual(5);
  expect(path.vertices[7]).toEqual(6);
  expect(path.vertices[8]).toEqual(7);
});

test('.checkLineContinuity returns false if there are less than 3 vertices', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  expect(path.checkLineContinuity(0, 0, 0)).toBeFalsy();
});

test('.checkLineContinuity returns false if the last point is different', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  path.addPoint(0, 0, 0);
  path.addPoint(1, 2, 3);

  expect(path.checkLineContinuity(1, 2, 4)).toBeFalsy();
});

test('.checkLineContinuity returns true if the last point is the same', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  path.addPoint(0, 0, 0);
  path.addPoint(1, 2, 3);

  expect(path.checkLineContinuity(1, 2, 3)).toBeTruthy();
});

test('.path returns an array of Vector3', () => {
  const path = new Path(PathType.Travel, undefined, undefined, undefined);

  path.addPoint(0, 0, 0);
  path.addPoint(1, 2, 3);

  const result = path.path();

  expect(result).not.toBeNull();
  expect(result.length).toEqual(2);
  expect(result[0]).toEqual({ x: 0, y: 0, z: 0 });
  expect(result[1]).toEqual({ x: 1, y: 2, z: 3 });
});

describe('.geometry', () => {
  test('returns an ExtrusionGeometry from the path', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result).not.toBeNull();
    expect(result).toBeInstanceOf(ExtrusionGeometry);
    expect(result.parameters.points.length).toEqual(2);
  });

  test('returns an ExtrusionGeometry with the path extrusion width', () => {
    const path = new Path(PathType.Travel, 9, undefined, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(9);
  });

  test('returns an ExtrusionGeometry with the path line height', () => {
    const path = new Path(PathType.Travel, undefined, 5, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result.parameters.lineHeight).toEqual(5);
  });

  test("the path's own dimensions win over the fallbacks", () => {
    const path = new Path(PathType.Travel, 9, 5, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(9);
    expect(result.parameters.lineHeight).toEqual(5);
  });

  test('the fallbacks win over dimensions the path derived from the moves', () => {
    const path = new Path(PathType.Extrusion, 9, 5, 0, true, true);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(2);
    expect(result.parameters.lineHeight).toEqual(7);
  });

  test('derived dimensions apply while no fallback is given', () => {
    const path = new Path(PathType.Extrusion, 9, 5, 0, true, true);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(9);
    expect(result.parameters.lineHeight).toEqual(5);
  });

  test('each dimension ranks against its own fallback', () => {
    const derivedWidth = new Path(PathType.Extrusion, 9, 5, 0, true, false);
    const derivedHeight = new Path(PathType.Extrusion, 9, 5, 0, false, true);
    [derivedWidth, derivedHeight].forEach((path) => {
      path.addPoint(0, 0, 0);
      path.addPoint(1, 2, 3);
    });
    const fallbacks = { extrusionWidthFallback: 2, lineHeightFallback: 7 };

    const widthResult = derivedWidth.geometry(fallbacks) as ExtrusionGeometry;
    const heightResult = derivedHeight.geometry(fallbacks) as ExtrusionGeometry;

    expect([widthResult.parameters.lineWidth, widthResult.parameters.lineHeight]).toEqual([2, 5]);
    expect([heightResult.parameters.lineWidth, heightResult.parameters.lineHeight]).toEqual([9, 7]);
  });

  test('the fallbacks fill in when the path has no dimensions of its own', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(2);
    expect(result.parameters.lineHeight).toEqual(7);
  });

  test('the built-in defaults apply when neither the path nor the caller supplies dimensions', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(Path.DEFAULT_EXTRUSION_WIDTH);
    expect(result.parameters.lineHeight).toEqual(Path.DEFAULT_LINE_HEIGHT);
  });

  test('per-point dimensions reach the geometry when they changed mid-path', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, 0.3);
    path.addPoint(20, 0, 0);

    const result = path.geometry() as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(Float32Array.from([0.4, 0.4, 0.6]));
    expect(result.parameters.lineHeight).toEqual(Float32Array.from([0.2, 0.2, 0.3]));
  });

  test('the fallbacks fill in per point for the points that carry no dimensions', () => {
    const path = new Path(PathType.Extrusion, undefined, undefined, 0);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, undefined);
    path.addPoint(20, 0, 0);

    const result = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;

    expect(result.parameters.lineWidth).toEqual(Float32Array.from([2, 2, 0.6]));
    expect(result.parameters.lineHeight).toEqual(Float32Array.from([7, 7, 7]));
  });

  test('the fallbacks rank per point against announced and derived dimensions', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0, true, true);
    path.addPoint(0, 0, 0);
    path.updateDimensions(0.6, 0.3, false, true);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, 0.25, false, false);
    path.addPoint(20, 0, 0);

    const derivedApplies = path.geometry() as ExtrusionGeometry;
    const fallbackApplies = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;

    expect(derivedApplies.parameters.lineWidth).toEqual(Float32Array.from([0.4, 0.6, 0.6]));
    expect(derivedApplies.parameters.lineHeight).toEqual(Float32Array.from([0.2, 0.3, 0.25]));
    // only the announced values (the last two widths, the last height) hold
    expect(fallbackApplies.parameters.lineWidth).toEqual(Float32Array.from([2, 0.6, 0.6]));
    expect(fallbackApplies.parameters.lineHeight).toEqual(Float32Array.from([7, 7, 0.25]));
  });

  test('a varying path whose points all resolve to the fallbacks is built from the single pair', () => {
    // every change along the path is a derived one, so the fallbacks flatten it
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0, true, true);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, 0.3, true, true);
    path.addPoint(20, 0, 0);

    const flattened = path.geometry({ extrusionWidthFallback: 2, lineHeightFallback: 7 }) as ExtrusionGeometry;
    const widthOnly = path.geometry({ extrusionWidthFallback: 2 }) as ExtrusionGeometry;

    expect(flattened.parameters.lineWidth).toEqual(2);
    expect(flattened.parameters.lineHeight).toEqual(7);
    // one dimension still varying keeps the per-point form for both
    expect(widthOnly.parameters.lineWidth).toEqual(Float32Array.from([2, 2, 2]));
    expect(widthOnly.parameters.lineHeight).toEqual(Float32Array.from([0.2, 0.2, 0.3]));
  });

  test('returns null if there are 0 vertices', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    const result = path.geometry();

    expect(result).toBeNull();
  });

  test('returns null if there are less than 6 vertices', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    path.addPoint(0, 0, 0);

    const result = path.geometry();

    expect(result).toBeNull();
  });
});

describe('.line', () => {
  test('returns a BufferGeometry from the path', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    path.addPoint(0, 0, 0);
    path.addPoint(1, 2, 3);

    const result = path.line();

    expect(result).not.toBeNull();
    const points = result.attributes['instanceStart'].array;
    expect(points).toEqual(Float32Array.from([0, 0, 0, 1, 2, 3]));
  });

  test('returns a BufferGeometry when there are no vertices', () => {
    const path = new Path(PathType.Travel, undefined, undefined, undefined);

    const result = path.line();

    expect(result).not.toBeNull();
    const points = result.attributes['instanceStart'].array;
    expect(points.length).toEqual(0);
  });
});

describe('.updateDimensions', () => {
  test('is a no-op while the dimensions do not change', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0);
    path.addPoint(0, 0, 0);

    path.updateDimensions(0.4, 0.2);

    expect(path.hasVaryingDimensions).toBe(false);
  });

  test('a change of origin alone is a change', () => {
    // the slicer announcing the very value that had been derived still moves
    // it above the renderer's setting, from that point on
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0, true, true);
    path.addPoint(0, 0, 0);

    path.updateDimensions(0.4, 0.2, false, true);
    path.addPoint(10, 0, 0);

    expect(path.hasVaryingDimensions).toBe(true);
    expect(path.extrusionWidthIsDerived).toBe(false);
    expect(path.lineHeightIsDerived).toBe(true);
    expect(path.resolveExtrusionWidthAt(0, 2)).toEqual(2);
    expect(path.resolveExtrusionWidthAt(1, 2)).toEqual(0.4);
    expect(path.resolveLineHeightAt(1, 7)).toEqual(7);

    path.updateDimensions(0.4, 0.2, false, false);
    path.addPoint(20, 0, 0);

    expect(path.resolveLineHeightAt(1, 7)).toEqual(7);
    expect(path.resolveLineHeightAt(2, 7)).toEqual(0.2);
  });

  test('backfills earlier points with the dimensions they were added under', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);

    path.updateDimensions(0.5, 0.3);
    path.addPoint(20, 0, 0);

    expect(path.hasVaryingDimensions).toBe(true);
    expect(path.extrusionWidthAt(0)).toEqual(0.4);
    expect(path.extrusionWidthAt(1)).toEqual(0.4);
    expect(path.extrusionWidthAt(2)).toEqual(0.5);
    expect(path.lineHeightAt(0)).toEqual(0.2);
    expect(path.lineHeightAt(1)).toEqual(0.2);
    expect(path.lineHeightAt(2)).toEqual(0.3);
  });

  test('lineHeightAt reports unknown heights as undefined', () => {
    const path = new Path(PathType.Extrusion, undefined, undefined, 0);
    path.addPoint(0, 0, 0);

    path.updateDimensions(0.5, undefined);
    path.addPoint(10, 0, 0);

    expect(path.lineHeightAt(0)).toBeUndefined();
    expect(path.lineHeightAt(1)).toBeUndefined();
  });

  test('lineHeightAt answers the single height of a uniform path', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0);
    path.addPoint(0, 0, 0);

    expect(path.lineHeightAt(0)).toEqual(0.2);
  });

  test('extrusionWidthAt reports unknown widths as undefined', () => {
    const path = new Path(PathType.Extrusion, undefined, undefined, 0);
    path.addPoint(0, 0, 0);

    path.updateDimensions(undefined, 0.3);
    path.addPoint(10, 0, 0);

    expect(path.extrusionWidthAt(0)).toBeUndefined();
    expect(path.extrusionWidthAt(1)).toBeUndefined();
  });

  test('extrusionWidthAt answers the single width of a uniform path', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0);
    path.addPoint(0, 0, 0);

    expect(path.extrusionWidthAt(0)).toEqual(0.4);
  });
});

describe('.splitLastSegment', () => {
  test('splits a multi-segment path into a body and the final segment', () => {
    const path = new Path(PathType.Extrusion, 0.5, 0.3, 2);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.addPoint(10, 10, 0);

    const { body, segment } = path.splitLastSegment();

    expect(segment.vertices).toEqual([10, 0, 0, 10, 10, 0]);
    // the body ends on the segment's first point, so no gap opens between them
    expect(body?.vertices).toEqual([0, 0, 0, 10, 0, 0]);
  });

  test('a two-point path splits into the segment alone', () => {
    const path = new Path(PathType.Extrusion, 0.5, 0.3, 0);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);

    const { body, segment } = path.splitLastSegment();

    expect(body).toBeNull();
    expect(segment.vertices).toEqual([0, 0, 0, 10, 0, 0]);
  });

  test('both halves carry the source travel type, extrusion settings and tool', () => {
    const path = new Path(PathType.Extrusion, 0.5, 0.3, 2);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.addPoint(10, 10, 0);

    const { body, segment } = path.splitLastSegment();

    [body, segment].forEach((half) => {
      expect(half.travelType).toBe(PathType.Extrusion);
      expect(half.extrusionWidth).toBe(0.5);
      expect(half.lineHeight).toBe(0.3);
      expect(half.tool).toBe(2);
    });
  });

  test('both halves carry where a uniform path got its dimensions', () => {
    const path = new Path(PathType.Extrusion, 0.5, 0.3, 0, true, false);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.addPoint(10, 10, 0);

    const { body, segment } = path.splitLastSegment();

    [body, segment].forEach((half) => {
      expect(half.extrusionWidthIsDerived).toBe(true);
      expect(half.lineHeightIsDerived).toBe(false);
    });
  });

  test('each half carries where its own slice of varying dimensions came from', () => {
    const path = new Path(PathType.Extrusion, 0.4, 0.2, 0, true, true);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, 0.3);
    path.addPoint(20, 0, 0);

    const { body, segment } = path.splitLastSegment();

    // the body ends before the slicer announced anything
    expect([body.extrusionWidthIsDerived, body.lineHeightIsDerived]).toEqual([true, true]);
    expect(body.resolveExtrusionWidthAt(1, 2)).toEqual(2);
    // the segment starts on a derived point and ends on an announced one
    expect([segment.extrusionWidthIsDerived, segment.lineHeightIsDerived]).toEqual([false, false]);
    expect(segment.resolveExtrusionWidthAt(0, 2)).toEqual(2);
    expect(segment.resolveExtrusionWidthAt(1, 2)).toEqual(0.6);
    expect(segment.resolveLineHeightAt(0, 7)).toEqual(7);
    expect(segment.resolveLineHeightAt(1, 7)).toEqual(0.3);
  });

  test('each half carries its own slice of varying dimensions', () => {
    const path = new Path(PathType.Extrusion, undefined, undefined, 0);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.updateDimensions(0.6, 0.3);
    path.addPoint(20, 0, 0);

    const { body, segment } = path.splitLastSegment();

    // the body's last point predates the change, so its dimensions stay unknown
    expect(body.hasVaryingDimensions).toBe(true);
    expect(body.extrusionWidth).toBeUndefined();
    expect(body.lineHeightAt(0)).toBeUndefined();
    // the segment ends after the change, so it carries the changed dimensions
    expect(segment.extrusionWidth).toEqual(0.6);
    expect(segment.lineHeight).toEqual(0.3);
    expect(segment.lineHeightAt(0)).toBeUndefined();
    expect(segment.lineHeightAt(1)).toEqual(0.3);
  });
});
