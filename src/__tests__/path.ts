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

  test('both halves carry the source travel type, extrusion settings, tool and babystep', () => {
    const path = new Path(PathType.Extrusion, 0.5, 0.3, 2, 0.25);
    path.addPoint(0, 0, 0);
    path.addPoint(10, 0, 0);
    path.addPoint(10, 10, 0);

    const { body, segment } = path.splitLastSegment();

    [body, segment].forEach((half) => {
      expect(half.travelType).toBe(PathType.Extrusion);
      expect(half.extrusionWidth).toBe(0.5);
      expect(half.lineHeight).toBe(0.3);
      expect(half.tool).toBe(2);
      expect(half.babystepZ).toBe(0.25);
    });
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
