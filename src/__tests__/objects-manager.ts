import { test, expect, describe, vi, beforeEach, afterEach } from 'vitest';
import { ObjectsManager } from '../objects-manager';
import { Path, PathType } from '../path';
import { BoundingBox } from '../bounding-box';
import { Scene, Color, Group, BatchedMesh, LineBasicMaterial } from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { createColorMaterial } from '../helpers/colorMaterial';

describe('ObjectsManager', () => {
  let scene: Scene;
  let objectsManager: ObjectsManager;

  beforeEach(() => {
    scene = new Scene();
    objectsManager = new ObjectsManager(scene, 0.4, 0.2, 0.6);
    objectsManager.renderTubes = false;
  });

  describe('constructor', () => {
    test('creates extrusions and travel moves groups', () => {
      expect(objectsManager.extrusionsGroup).toBeInstanceOf(Group);
      expect(objectsManager.travelMovesGroup).toBeInstanceOf(Group);
    });

    test('adds groups to scene', () => {
      expect(scene.children).toContain(objectsManager.extrusionsGroup);
      expect(scene.children).toContain(objectsManager.travelMovesGroup);
    });

    test('names the groups correctly', () => {
      expect(objectsManager.extrusionsGroup.name).toBe('Extrusions');
      expect(objectsManager.travelMovesGroup.name).toBe('Travel Moves');
    });

    test('sets line width and height', () => {
      expect(objectsManager.lineWidth).toBe(0.4);
      expect(objectsManager.lineHeight).toBe(0.2);
    });

    test('leaves lineHeight undefined when not provided, so each path uses its own', () => {
      expect(new ObjectsManager(new Scene(), 0.4).lineHeight).toBeUndefined();
    });

    test('sets extrusion width', () => {
      expect(objectsManager.extrusionWidth).toBe(0.6);
    });

    test('starts with no clipping planes until a layer range is set', () => {
      expect(objectsManager.clippingPlanes.length).toBe(0);
    });
  });

  describe('visibility controls', () => {
    describe('setTravelsVisible', () => {
      test('hides the travel moves group', () => {
        objectsManager.setTravelsVisible(true);
        objectsManager.setTravelsVisible(false);

        expect(objectsManager.travelMovesGroup.visible).toBe(false);
      });

      test('shows the travel moves group', () => {
        objectsManager.setTravelsVisible(false);
        objectsManager.setTravelsVisible(true);

        expect(objectsManager.travelMovesGroup.visible).toBe(true);
      });

      test('leaves the geometry in place when hiding', () => {
        objectsManager.renderTravelLines([createTestPath()], new Color(0xff0000));

        objectsManager.setTravelsVisible(false);

        expect(objectsManager.travelMovesGroup.children.length).toBe(1);
      });
    });

    describe('setExtrusionsVisible', () => {
      test('hides the extrusions group', () => {
        objectsManager.setExtrusionsVisible(true);
        objectsManager.setExtrusionsVisible(false);

        expect(objectsManager.extrusionsGroup.visible).toBe(false);
      });

      test('shows the extrusions group', () => {
        objectsManager.setExtrusionsVisible(false);
        objectsManager.setExtrusionsVisible(true);

        expect(objectsManager.extrusionsGroup.visible).toBe(true);
      });
    });
  });

  describe('renderTravelLines', () => {
    test('adds rendered paths to travelMovesGroup', () => {
      const path = createTestPath();
      const color = new Color(0xff0000);

      objectsManager.renderTravelLines([path], color);

      expect(objectsManager.travelMovesGroup.children.length).toBe(1);
    });

    test('does not re-render already rendered paths', () => {
      const path = createTestPath();
      const color = new Color(0xff0000);

      objectsManager.renderTravelLines([path], color);
      objectsManager.renderTravelLines([path], color);

      expect(objectsManager.travelMovesGroup.children.length).toBe(1);
    });

    test('renders only unrendered paths from a mixed array', () => {
      const path1 = createTestPath();
      const path2 = createTestPath();
      const color = new Color(0xff0000);

      objectsManager.renderTravelLines([path1], color);
      const initialChildren = objectsManager.travelMovesGroup.children.length;

      objectsManager.renderTravelLines([path1, path2], color);

      expect(objectsManager.travelMovesGroup.children.length).toBe(initialChildren + 1);
    });
  });

  describe('renderExtrusionLines', () => {
    test('adds rendered paths to extrusionsGroup', () => {
      const path = createTestPath();
      const color = new Color(0x00ff00);

      objectsManager.renderExtrusionLines([path], color);

      expect(objectsManager.extrusionsGroup.children.length).toBe(1);
    });

    test('does not re-render already rendered paths', () => {
      const path = createTestPath();
      const color = new Color(0x00ff00);

      objectsManager.renderExtrusionLines([path], color);
      objectsManager.renderExtrusionLines([path], color);

      expect(objectsManager.extrusionsGroup.children.length).toBe(1);
    });

    describe('vertex packing', () => {
      test('emits one segment per pair of consecutive points', () => {
        // 3 points -> 2 segments -> 12 floats
        objectsManager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));

        expect(positionsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)).toHaveLength(12);
      });

      test('packs several paths back to back', () => {
        objectsManager.renderExtrusionLines([createTestPath(), createTestPath()], new Color(0x00ff00));

        expect(positionsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)).toHaveLength(24);
      });

      test('offsets each point below the nozzle height', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.2);
        const path = new Path(PathType.Extrusion, 0.6, 0.2, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // y drops by 0.1, z drops by half the line height
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9]));
      });

      test('offsets each path by its own line height', () => {
        const manager = new ObjectsManager(new Scene(), 0.4);
        const thin = new Path(PathType.Extrusion, 0.6, 0.2, 0);
        thin.addPoint(1, 2, 3);
        thin.addPoint(4, 5, 6);
        const thick = new Path(PathType.Extrusion, 0.6, 0.4, 0);
        thick.addPoint(1, 2, 3);
        thick.addPoint(4, 5, 6);

        manager.renderExtrusionLines([thin, thick], new Color(0x00ff00));

        // z drops by half of each path's own height: 0.1 and 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9, 1, 1.9, 2.8, 4, 4.9, 5.8]));
      });

      test('a path with varying heights offsets each point by its own height', () => {
        const manager = new ObjectsManager(new Scene(), 0.4);
        const path = new Path(PathType.Extrusion, 0.6, 0.2, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);
        path.updateDimensions(0.6, 0.4);
        path.addPoint(7, 8, 9);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half of each point's own height: 0.1, 0.1, then 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9, 4, 4.9, 5.9, 7, 7.9, 8.8]));
      });

      test('the global line height fills in per point when a varying path has unknown heights', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);
        const path = new Path(PathType.Extrusion, undefined, undefined, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);
        path.updateDimensions(0.6, 0.2);
        path.addPoint(7, 8, 9);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // the unknown points fall back to the global 0.4, the last uses its own 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.8, 4, 4.9, 5.8, 4, 4.9, 5.8, 7, 7.9, 8.9]));
      });

      test('the built-in default height fills in per point without a global', () => {
        const manager = new ObjectsManager(new Scene(), 0.4);
        const path = new Path(PathType.Extrusion, undefined, undefined, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);
        path.updateDimensions(0.6, 0.4);
        path.addPoint(7, 8, 9);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // the unknown points fall back to the built-in 0.2, the last uses its own 0.4
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9, 4, 4.9, 5.9, 7, 7.9, 8.8]));
      });

      test("a path's own height wins over the global line height", () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);
        const path = new Path(PathType.Extrusion, 0.6, 0.2, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half the path's own 0.2, not the global 0.4
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9]));
      });

      test('the global line height fills in for a path without its own', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);
        const path = new Path(PathType.Extrusion, undefined, undefined, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half the global 0.4
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.8, 4, 4.9, 5.8]));
      });

      test('the global line height wins over a height the path derived from the moves', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);
        const path = new Path(PathType.Extrusion, 0.6, 0.2, 0, true, true);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half the global 0.4, not the derived 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.8, 4, 4.9, 5.8]));
      });

      test('a derived height applies while no global line height is set', () => {
        const manager = new ObjectsManager(new Scene(), 0.4);
        const path = new Path(PathType.Extrusion, 0.6, 0.4, 0, true, true);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half the derived 0.4, not the built-in 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.8, 4, 4.9, 5.8]));
      });

      /** Two derived points at height 0.2, then one the slicer announced at 0.6 */
      const mixedOriginPath = () => {
        const path = new Path(PathType.Extrusion, 0.6, 0.2, 0, true, true);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);
        path.updateDimensions(0.6, 0.6);
        path.addPoint(7, 8, 9);
        return path;
      };

      test('the global line height ranks per point: over derived heights, under announced ones', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);

        manager.renderExtrusionLines([mixedOriginPath()], new Color(0x00ff00));

        // the derived points take the global 0.4, the announced one keeps its 0.6
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.8, 4, 4.9, 5.8, 4, 4.9, 5.8, 7, 7.9, 8.7]));
      });

      test('clearing the global line height brings the derived heights back per point', () => {
        const manager = new ObjectsManager(new Scene(), 0.4, 0.4);
        manager.setLineHeight(undefined);

        manager.renderExtrusionLines([mixedOriginPath()], new Color(0x00ff00));

        // the derived points are back at their own 0.2, the announced one is untouched
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9, 4, 4.9, 5.9, 7, 7.9, 8.7]));
      });

      test('the built-in default height applies when neither the path nor a global is set', () => {
        const manager = new ObjectsManager(new Scene(), 0.4);
        const path = new Path(PathType.Extrusion, undefined, undefined, 0);
        path.addPoint(1, 2, 3);
        path.addPoint(4, 5, 6);

        manager.renderExtrusionLines([path], new Color(0x00ff00));

        // z drops by half the built-in 0.2
        const positions = positionsOf(manager.extrusionsGroup.children[0] as LineSegments2);
        expect(positions).toEqual(new Float32Array([1, 1.9, 2.9, 4, 4.9, 5.9]));
      });

      test('produces an empty buffer for a path too short to make a segment', () => {
        const tooShort = new Path(PathType.Extrusion, 0.6, 0.2, 0);
        tooShort.addPoint(0, 0, 0);

        objectsManager.renderExtrusionLines([tooShort], new Color(0x00ff00));

        expect(positionsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)).toHaveLength(0);
      });

      test('hands three.js a Float32Array so it does not have to convert one', () => {
        objectsManager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));

        expect(positionsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)).toBeInstanceOf(Float32Array);
      });
    });

    describe('layer gradient', () => {
      test('leaves lines flat when the gradient is off', () => {
        objectsManager.renderExtrusionLines([layerPath(0)], new Color(0x00ff00));

        const line = objectsManager.extrusionsGroup.children[0] as LineSegments2;
        expect((line.material as LineMaterial).vertexColors).toBe(false);
        expect(line.geometry.attributes.instanceColorStart).toBeUndefined();
      });

      test('bakes a per-layer brightness into the vertex colors when enabled', () => {
        objectsManager.gradientEnabled = true;
        objectsManager.layerCount = 2;

        objectsManager.renderExtrusionLines([layerPath(0)], new Color(0x00ff00));

        const line = objectsManager.extrusionsGroup.children[0] as LineSegments2;
        expect((line.material as LineMaterial).vertexColors).toBe(true);
        // 3 points -> 2 segments -> 6 grayscale floats per segment
        const colors = colorsOf(line);
        expect(colors).toHaveLength(12);
        // layer 0 of 2 -> 0.1 + 0.7 * 0 / 2 = 0.1, the same grayscale on every channel
        colors.forEach((channel) => expect(channel).toBeCloseTo(0.1));
      });

      test('brightens higher layers', () => {
        objectsManager.gradientEnabled = true;
        objectsManager.layerCount = 2;

        objectsManager.renderExtrusionLines([layerPath(1)], new Color(0x00ff00));

        // layer 1 of 2 -> 0.1 + 0.7 * 1 / 2 = 0.45
        expect(colorsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)[0]).toBeCloseTo(0.45);
      });

      test('keeps lines flat for a non-planar job with no layers', () => {
        objectsManager.gradientEnabled = true;
        objectsManager.layerCount = 0;

        objectsManager.renderExtrusionLines([layerPath(0)], new Color(0x00ff00));

        const line = objectsManager.extrusionsGroup.children[0] as LineSegments2;
        expect((line.material as LineMaterial).vertexColors).toBe(false);
      });

      test('renders a path with no layer index at full brightness', () => {
        objectsManager.gradientEnabled = true;
        objectsManager.layerCount = 2;
        const path = createTestPath(); // no layerIndex assigned

        objectsManager.renderExtrusionLines([path], new Color(0x00ff00));

        expect(colorsOf(objectsManager.extrusionsGroup.children[0] as LineSegments2)[0]).toBe(1);
      });

      test('never gradients travel moves', () => {
        objectsManager.gradientEnabled = true;
        objectsManager.layerCount = 2;

        objectsManager.renderTravelLines([layerPath(0)], new Color(0xff0000));

        const line = objectsManager.travelMovesGroup.children[0] as LineSegments2;
        expect((line.material as LineMaterial).vertexColors).toBe(false);
      });
    });
  });

  describe('renderExtrusionTubes', () => {
    test('adds rendered paths to extrusionsGroup', () => {
      const path = createTestPath();
      const color = new Color(0x0000ff);

      objectsManager.renderExtrusionTubes([path], color);

      expect(objectsManager.extrusionsGroup.children.length).toBe(1);
    });

    test('does not re-render already rendered paths', () => {
      const path = createTestPath();
      const color = new Color(0x0000ff);

      objectsManager.renderExtrusionTubes([path], color);
      objectsManager.renderExtrusionTubes([path], color);

      expect(objectsManager.extrusionsGroup.children.length).toBe(1);
    });

    test('skips paths too short to produce geometry', () => {
      const tooShort = new Path(PathType.Extrusion, 0.6, 0.2, 0);
      tooShort.addPoint(0, 0, 0);

      objectsManager.renderExtrusionTubes([tooShort], new Color(0x0000ff));
      const empty = objectsManager.extrusionsGroup.children[0] as BatchedMesh;

      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));
      const populated = objectsManager.extrusionsGroup.children[1] as BatchedMesh;

      expect(empty.geometry?.attributes?.position).toBeUndefined();
      expect(populated.geometry.attributes.position.count).toBeGreaterThan(0);
    });

    test('adds material to materials array', () => {
      const path = createTestPath();
      const color = new Color(0x0000ff);

      const initialMaterialCount = objectsManager.materials.length;
      objectsManager.renderExtrusionTubes([path], color);

      expect(objectsManager.materials.length).toBe(initialMaterialCount + 1);
    });

    test('tools sharing a color get their own materials, so recoloring one leaves the other alone', () => {
      const color = new Color(0x0000ff);
      objectsManager.renderExtrusionTubes([createTestPath()], color, 0);
      objectsManager.renderExtrusionTubes([createTestPath()], color, 1);

      expect(objectsManager.materials[0]).not.toBe(objectsManager.materials[1]);

      objectsManager.setExtrusionColor([new Color(0x00ff00), color]);

      expect(objectsManager.materials[0].uniforms.uColor.value.getHex()).toBe(0x00ff00);
      expect(objectsManager.materials[1].uniforms.uColor.value.getHex()).toBe(0x0000ff);
    });

    test('a fresh manager does not resurrect materials from a disposed one', () => {
      const first = new ObjectsManager(new Scene(), 0.4, 0.2, 0.6);
      first.renderExtrusionTubes([createTestPath()], new Color(0x123456));
      const firstMaterial = first.materials[0];
      first.dispose();

      const second = new ObjectsManager(new Scene(), 0.4, 0.2, 0.6);
      second.renderExtrusionTubes([createTestPath()], new Color(0x123456));

      expect(second.materials[0]).not.toBe(firstMaterial);
      second.dispose();
    });

    // The per-tool isolation above only holds because createColorMaterial builds a new
    // material every call. Callers write straight into the uniforms (recoloring, clipping),
    // so a cached/shared instance would make one write show up on every mesh that started
    // from the same color.
    test('createColorMaterial returns a fresh material per call, so uniform writes do not bleed', () => {
      const first = createColorMaterial(0x0000ff, 0.3, 0.6, 1.1);
      const second = createColorMaterial(0x0000ff, 0.3, 0.6, 1.1);

      expect(second).not.toBe(first);
      expect(second.uniforms).not.toBe(first.uniforms);

      first.uniforms.uColor.value.setHex(0x00ff00);
      first.uniforms.clipMinY.value = 5;

      expect(second.uniforms.uColor.value.getHex()).toBe(0x0000ff);
      expect(second.uniforms.clipMinY.value).toBe(-Infinity);

      first.dispose();
      second.dispose();
    });

    // three.js only grew BatchedMesh.addInstance after the oldest version we support, so
    // createBatchMesh calls it optionally — that `?.` is what lets webgl1 browsers still
    // get a batched mesh. Simulate the older build by removing the method: nothing may
    // throw, and the geometry must still land in the mesh.
    test('batches geometry on a three.js build with no BatchedMesh.addInstance', () => {
      const addInstance = BatchedMesh.prototype.addInstance;
      Reflect.deleteProperty(BatchedMesh.prototype, 'addInstance');

      try {
        expect(BatchedMesh.prototype.addInstance).toBeUndefined();
        expect(() => objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff))).not.toThrow();

        const mesh = objectsManager.extrusionsGroup.children[0] as BatchedMesh;
        expect(mesh).toBeInstanceOf(BatchedMesh);
        expect(mesh.geometry.attributes.position.count).toBeGreaterThan(0);
      } finally {
        BatchedMesh.prototype.addInstance = addInstance;
      }
    });
  });

  describe('renderExtrusionsInColor / revertHighlight', () => {
    const highlights = () => objectsManager.extrusionsGroup.children.filter((child) => child.userData.highlight);

    test('draws the paths as a highlight overlay', () => {
      const path = createTestPath();

      objectsManager.renderExtrusionsInColor([path], new Color(0x00ff00));

      expect(highlights().length).toBe(1);
    });

    test('draws nothing for paths already claimed', () => {
      const path = createTestPath();
      objectsManager.renderExtrusionsInColor([path], new Color(0x00ff00));

      objectsManager.renderExtrusionsInColor([path], new Color(0xff0000));

      expect(highlights().length).toBe(1);
    });

    test('revertHighlight removes the overlay and forgets its paths were rendered', () => {
      const path = createTestPath();
      objectsManager.renderExtrusionsInColor([path], new Color(0x00ff00));

      objectsManager.revertHighlight();

      expect(highlights().length).toBe(0);
      // the path is drawable again, proving it was unclaimed
      objectsManager.renderExtrusionsInColor([path], new Color(0x0000ff));
      expect(highlights().length).toBe(1);
    });

    test('revertHighlight leaves paths the per-tool batches drew rendered', () => {
      // the highlight only claims its own draws — reverting must not unclaim a
      // normally drawn path, or the next render would draw it a second time
      const normal = createTestPath();
      const highlighted = createTestPath();
      objectsManager.renderExtrusions([normal]);
      objectsManager.renderExtrusionsInColor([highlighted], new Color(0x00ff00));

      objectsManager.revertHighlight();
      const childrenBefore = objectsManager.extrusionsGroup.children.length;
      objectsManager.renderPaths([normal], { travels: false, extrusions: true });

      expect(objectsManager.extrusionsGroup.children.length).toBe(childrenBefore);
    });

    test('revertHighlight disposes a tube highlight', () => {
      objectsManager.renderTubes = true;
      const path = createTestPath();
      objectsManager.renderExtrusionsInColor([path], new Color(0x00ff00));
      const disposeSpy = vi.spyOn(highlights()[0] as BatchedMesh, 'dispose');

      objectsManager.revertHighlight();

      expect(disposeSpy).toHaveBeenCalledTimes(1);
    });

    test('revertHighlight unclaims paths recorded through claimPaths', () => {
      const path = createTestPath();
      objectsManager.claimPaths([path]);

      objectsManager.revertHighlight();

      objectsManager.renderExtrusionsInColor([path], new Color(0x0000ff));
      expect(highlights().length).toBe(1);
    });

    test('reset drops the highlight tracking, making a later revert a no-op', () => {
      const path = createTestPath();
      objectsManager.renderExtrusionsInColor([path], new Color(0x00ff00));

      objectsManager.reset();

      expect(() => objectsManager.revertHighlight()).not.toThrow();
      expect(objectsManager.extrusionsGroup.children.length).toBe(0);
    });
  });

  describe('dispose', () => {
    test('removes extrusionsGroup from parent', () => {
      objectsManager.dispose();

      expect(scene.children).not.toContain(objectsManager.extrusionsGroup);
    });

    test('removes travelMovesGroup from parent', () => {
      objectsManager.dispose();

      expect(scene.children).not.toContain(objectsManager.travelMovesGroup);
    });

    test('disposes all disposables', () => {
      const mockDisposable = { dispose: vi.fn() };
      objectsManager.disposables.push(mockDisposable);

      objectsManager.dispose();

      expect(mockDisposable.dispose).toHaveBeenCalledTimes(1);
    });

    test('clears disposables array after dispose', () => {
      const mockDisposable = { dispose: vi.fn() };
      objectsManager.disposables.push(mockDisposable);

      objectsManager.dispose();

      expect(objectsManager.disposables.length).toBe(0);
    });
  });

  describe('reset', () => {
    test('empties both groups', () => {
      objectsManager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));
      objectsManager.renderTravelLines([createTestPath()], new Color(0xff0000));

      objectsManager.reset();

      expect(objectsManager.extrusionsGroup.children.length).toBe(0);
      expect(objectsManager.travelMovesGroup.children.length).toBe(0);
    });

    test('allows the same paths to be rendered again', () => {
      const path = createTestPath();
      const color = new Color(0x00ff00);
      objectsManager.renderExtrusionLines([path], color);

      objectsManager.reset();
      objectsManager.renderExtrusionLines([path], color);

      expect(objectsManager.extrusionsGroup.children.length).toBe(1);
    });

    test('disposes geometries and materials it is discarding', () => {
      const mockDisposable = { dispose: vi.fn() };
      objectsManager.disposables.push(mockDisposable);

      objectsManager.reset();

      expect(mockDisposable.dispose).toHaveBeenCalledTimes(1);
      expect(objectsManager.disposables.length).toBe(0);
    });

    test('clears the shader materials', () => {
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      objectsManager.reset();

      expect(objectsManager.materials.length).toBe(0);
    });
  });

  describe('updateClippingPlanes', () => {
    test('updates shader materials with min and max Z values', () => {
      const path = createTestPath();
      const color = new Color(0x0000ff);
      objectsManager.renderExtrusionTubes([path], color);

      objectsManager.updateClippingPlanes(1.0, 10.0);

      objectsManager.materials.forEach((material) => {
        expect(material.uniforms.clipMinY.value).toBe(1.0);
        expect(material.uniforms.clipMaxY.value).toBe(10.0);
      });
    });

    test('an open-ended range resets tube uniforms to infinities', () => {
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));
      objectsManager.updateClippingPlanes(1.0, 10.0);

      objectsManager.updateClippingPlanes();

      objectsManager.materials.forEach((material) => {
        expect(material.uniforms.clipMinY.value).toBe(-Infinity);
        expect(material.uniforms.clipMaxY.value).toBe(Infinity);
      });
      expect(objectsManager.clippingPlanes).toHaveLength(0);
    });

    test('stores the planes for the current layer range', () => {
      objectsManager.updateClippingPlanes(1.0, 10.0);

      expect(objectsManager.clippingPlanes.length).toBe(2);
    });

    test('applies the current planes to lines rendered afterwards', () => {
      objectsManager.updateClippingPlanes(1.0, 10.0);

      objectsManager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));

      const line = objectsManager.extrusionsGroup.children[0] as LineSegments2;
      expect((line.material as LineMaterial).clippingPlanes).toEqual(objectsManager.clippingPlanes);
    });

    test('re-clips lines that were already in the scene', () => {
      objectsManager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));
      objectsManager.renderTravelLines([createTestPath()], new Color(0xff0000));

      objectsManager.updateClippingPlanes(2.0, 20.0);

      const extrusion = objectsManager.extrusionsGroup.children[0] as LineSegments2;
      const travel = objectsManager.travelMovesGroup.children[0] as LineSegments2;
      expect((extrusion.material as LineMaterial).clippingPlanes).toBe(objectsManager.clippingPlanes);
      expect((travel.material as LineMaterial).clippingPlanes).toBe(objectsManager.clippingPlanes);
    });

    test('applies the current range to tube materials created afterwards', () => {
      objectsManager.updateClippingPlanes(1.0, 10.0);

      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      const [material] = objectsManager.materials;
      expect(material.uniforms.clipMinY.value).toBe(1.0);
      expect(material.uniforms.clipMaxY.value).toBe(10.0);
    });

    test('keeps the layer range across a rebuild', () => {
      objectsManager.updateClippingPlanes(1.0, 10.0);
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      // a rebuild throws the materials away and makes new ones
      objectsManager.reset();
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      const [material] = objectsManager.materials;
      expect(material.uniforms.clipMinY.value).toBe(1.0);
      expect(material.uniforms.clipMaxY.value).toBe(10.0);
    });
  });

  describe('renderPaths', () => {
    function createTravelPath(): Path {
      const path = new Path(PathType.Travel, 0.6, 0.2, 0);
      path.addPoint(0, 0, 0);
      path.addPoint(10, 10, 0);
      return path;
    }

    function createToolPath(tool: number): Path {
      const path = new Path(PathType.Extrusion, 0.6, 0.2, tool);
      path.addPoint(0, 0, 0);
      path.addPoint(10, 0, 0);
      return path;
    }

    test('routes each path to its category and tool', () => {
      objectsManager.setExtrusionColor([new Color(0xff0000), new Color(0x00ff00), new Color(0x0000ff)]);

      objectsManager.renderPaths([createTravelPath(), createToolPath(0), createToolPath(2)], {
        travels: true,
        extrusions: true
      });

      expect(objectsManager.travelMovesGroup.children).toHaveLength(1);
      const [tool0, tool2] = objectsManager.extrusionsGroup.children as LineSegments2[];
      expect((tool0.material as LineMaterial).color.getHex()).toBe(0xff0000);
      expect((tool2.material as LineMaterial).color.getHex()).toBe(0x0000ff);
    });

    test('a disabled category leaves its paths unrendered for later', () => {
      const paths = [createTravelPath(), createToolPath(0)];

      objectsManager.renderPaths(paths, { travels: false, extrusions: false });
      expect(objectsManager.travelMovesGroup.children).toHaveLength(0);
      expect(objectsManager.extrusionsGroup.children).toHaveLength(0);

      objectsManager.renderPaths(paths, { travels: true, extrusions: true });
      expect(objectsManager.travelMovesGroup.children).toHaveLength(1);
      expect(objectsManager.extrusionsGroup.children).toHaveLength(1);
    });

    test('a growing prefix draws each path exactly once', () => {
      const paths = [createToolPath(0), createToolPath(0), createToolPath(0)];

      objectsManager.renderPaths(paths.slice(0, 1), { travels: true, extrusions: true });
      objectsManager.renderPaths(paths.slice(0, 3), { travels: true, extrusions: true });
      objectsManager.renderPaths(paths.slice(0, 3), { travels: true, extrusions: true });

      const lines = objectsManager.extrusionsGroup.children as LineSegments2[];
      const segments = lines.reduce((total, line) => total + positionsOf(line).length / 6, 0);
      expect(segments).toBe(3);
    });
  });

  describe('renderExtrusions', () => {
    test('renders lines when renderTubes is off', () => {
      objectsManager.renderExtrusions([createTestPath()]);

      expect(objectsManager.extrusionsGroup.children[0]).toBeInstanceOf(LineSegments2);
    });

    test('renders tubes when renderTubes is on', () => {
      objectsManager.renderTubes = true;

      objectsManager.renderExtrusions([createTestPath()]);

      expect(objectsManager.extrusionsGroup.children[0]).toBeInstanceOf(BatchedMesh);
    });

    test('draws each tool in the color its array entry resolves to', () => {
      objectsManager.setExtrusionColor([new Color(0xff0000), new Color(0x0000ff)]);

      objectsManager.renderExtrusions([createTestPath()], 0);
      objectsManager.renderExtrusions([createTestPath()], 1);

      const [tool0, tool1] = objectsManager.extrusionsGroup.children as LineSegments2[];
      expect((tool0.material as LineMaterial).color.getHex()).toBe(0xff0000);
      expect((tool1.material as LineMaterial).color.getHex()).toBe(0x0000ff);
    });

    test('draws tubes in the color the tool resolves to', () => {
      objectsManager.renderTubes = true;
      objectsManager.setExtrusionColor([new Color(0xff0000), new Color(0x0000ff)]);

      objectsManager.renderExtrusions([createTestPath()], 1);

      expect(objectsManager.materials[1].uniforms.uColor.value.getHex()).toBe(0x0000ff);
    });
  });

  describe('appearance changes', () => {
    test('setExtrusionColor updates the tube material uniform', () => {
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x000000));
      const color = new Color(0x00ff00);

      objectsManager.setExtrusionColor(color);

      expect(objectsManager.materials[0].uniforms.uColor.value).toBe(color);
    });

    test('an array setExtrusionColor recolors each tool independently', () => {
      const original = new Color(0x000000);
      const updated = new Color(0x00ff00);
      objectsManager.renderExtrusionLines([createTestPath()], original, 0);
      objectsManager.renderExtrusionLines([createTestPath()], original, 1);

      objectsManager.setExtrusionColor([original, updated]);

      const [tool0, tool1] = objectsManager.extrusionsGroup.children as LineSegments2[];
      expect((tool0.material as LineMaterial).color.equals(original)).toBe(true);
      expect((tool1.material as LineMaterial).color.equals(updated)).toBe(true);
    });

    test('setExtrusionColor without a tool index recolors the lines of every tool', () => {
      const original = new Color(0x000000);
      const updated = new Color(0x00ff00);
      objectsManager.renderExtrusionLines([createTestPath()], original, 0);
      objectsManager.renderExtrusionLines([createTestPath()], original, 2);

      objectsManager.setExtrusionColor(updated);

      objectsManager.extrusionsGroup.children.forEach((child) => {
        expect(((child as LineSegments2).material as LineMaterial).color.equals(updated)).toBe(true);
      });
    });

    test('setExtrusionColor without a tool index recolors every tube material', () => {
      objectsManager.renderTubes = true;
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0xff0000), 0);
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff), 1);
      const updated = new Color(0x00ff00);

      objectsManager.setExtrusionColor(updated);

      objectsManager.materials.forEach((material) => {
        expect(material.uniforms.uColor.value).toBe(updated);
      });
    });

    test('setExtrusionColor without a tool index tolerates a material without uniforms', () => {
      objectsManager.renderTubes = true;
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0xff0000), 0);
      objectsManager.materials[1] = {} as (typeof objectsManager.materials)[number];
      const updated = new Color(0x00ff00);

      expect(() => objectsManager.setExtrusionColor(updated)).not.toThrow();

      expect(objectsManager.materials[0].uniforms.uColor.value).toBe(updated);
    });

    test('setTravelColor ignores non-line children in the travel group', () => {
      objectsManager.renderTravelLines([createTestPath()], new Color(0x000000));
      objectsManager.travelMovesGroup.add(new Group());
      const updated = new Color(0x00ff00);

      expect(() => objectsManager.setTravelColor(updated)).not.toThrow();

      const line = objectsManager.travelMovesGroup.children[0] as LineSegments2;
      expect((line.material as LineMaterial).color.equals(updated)).toBe(true);
    });

    test('lighting updates skip materials missing the uniform', () => {
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0xff0000), 0);
      objectsManager.materials[1] = { uniforms: {} } as (typeof objectsManager.materials)[number];

      expect(() => objectsManager.setBrightness(2)).not.toThrow();

      expect(objectsManager.materials[0].uniforms.brightness.value).toBe(2);
    });

    test('a shrunken color array repaints line-drawn tools with the fallback', () => {
      objectsManager.setExtrusionColor([new Color(0xff0000), new Color(0x00ff00), new Color(0x0000ff)]);
      objectsManager.renderExtrusions([createTestPath()], 0);
      objectsManager.renderExtrusions([createTestPath()], 1);
      objectsManager.renderExtrusions([createTestPath()], 2);
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      objectsManager.setExtrusionColor([new Color(0x123456)]);

      const lines = objectsManager.extrusionsGroup.children as LineSegments2[];
      lines.forEach((line) => {
        expect((line.material as LineMaterial).color.getHex()).toBe(0x123456);
      });
      warn.mockRestore();
    });

    test('setTravelColor is used as the default when travel lines draw later', () => {
      objectsManager.setTravelColor(new Color(0x654321));

      objectsManager.renderTravelLines([createTestPath()]);

      const travel = objectsManager.travelMovesGroup.children[0] as LineSegments2;
      expect((travel.material as LineMaterial).color.getHex()).toBe(0x654321);
    });

    test('setExtrusionColor reuses the existing geometry', () => {
      objectsManager.renderExtrusionLines([createTestPath()], new Color(0x000000));
      const before = objectsManager.extrusionsGroup.children[0];

      objectsManager.setExtrusionColor(new Color(0x00ff00));

      expect(objectsManager.extrusionsGroup.children[0]).toBe(before);
    });

    test('setTravelColor recolors the travel lines', () => {
      objectsManager.renderTravelLines([createTestPath()], new Color(0x000000));
      const color = new Color(0xff00ff);

      objectsManager.setTravelColor(color);

      const line = objectsManager.travelMovesGroup.children[0] as LineSegments2;
      expect((line.material as LineMaterial).color.equals(color)).toBe(true);
    });

    test('lighting setters update the shader uniforms', () => {
      objectsManager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      objectsManager.setAmbientLight(0.9);
      objectsManager.setDirectionalLight(0.8);
      objectsManager.setBrightness(0.7);

      const [material] = objectsManager.materials;
      expect(material.uniforms.ambient.value).toBe(0.9);
      expect(material.uniforms.directional.value).toBe(0.8);
      expect(material.uniforms.brightness.value).toBe(0.7);
    });
  });

  describe('geometry-invalidating changes', () => {
    let onRebuildNeeded: ReturnType<typeof vi.fn>;
    let manager: ObjectsManager;

    beforeEach(() => {
      vi.useFakeTimers();
      onRebuildNeeded = vi.fn();
      manager = new ObjectsManager(new Scene(), 0.4, 0.2, 0.6, onRebuildNeeded);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test.each([
      ['setLineWidth', () => manager.setLineWidth(2)],
      ['setLineHeight', () => manager.setLineHeight(0.5)],
      ['setLineHeight back to per-path', () => manager.setLineHeight(undefined)],
      ['setExtrusionWidth', () => manager.setExtrusionWidth(1.2)],
      ['setRenderTubes', () => manager.setRenderTubes(false)]
    ])('%s asks for a rebuild', (_name, change) => {
      change();
      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(onRebuildNeeded).toHaveBeenCalledTimes(1);
    });

    test('discards the existing geometry before rebuilding', () => {
      manager.renderExtrusionLines([createTestPath()], new Color(0x00ff00));

      manager.setLineWidth(2);
      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(manager.extrusionsGroup.children.length).toBe(0);
    });

    test.each([
      ['setLineWidth', () => manager.setLineWidth(0.4)],
      ['setLineHeight', () => manager.setLineHeight(0.2)],
      ['setExtrusionWidth', () => manager.setExtrusionWidth(0.6)],
      ['setRenderTubes', () => manager.setRenderTubes(true)]
    ])('%s does not rebuild when the value is unchanged', (_name, change) => {
      change();
      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(onRebuildNeeded).not.toHaveBeenCalled();
    });

    test('coalesces a burst of changes into a single rebuild', () => {
      manager.setLineWidth(1);
      manager.setLineWidth(2);
      manager.setLineWidth(3);
      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(onRebuildNeeded).toHaveBeenCalledTimes(1);
    });

    test('appearance and visibility changes never ask for a rebuild', () => {
      manager.renderExtrusionTubes([createTestPath()], new Color(0x0000ff));

      manager.setExtrusionColor(new Color(0x00ff00));
      manager.setTravelColor(new Color(0xff0000));
      manager.setBrightness(0.5);
      manager.setTravelsVisible(false);
      manager.setExtrusionsVisible(false);
      manager.updateClippingPlanes(1, 10);
      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(onRebuildNeeded).not.toHaveBeenCalled();
    });

    test('a pending rebuild does not fire after dispose', () => {
      manager.setLineWidth(2);
      manager.dispose();

      vi.advanceTimersByTime(ObjectsManager.rebuildDebounce);

      expect(onRebuildNeeded).not.toHaveBeenCalled();
    });
  });

  describe('build volume', () => {
    const dimensions = { x: 100, y: 120, z: 50, smallGrid: false };

    test('setBuildVolume adds the visualization to the scene', () => {
      objectsManager.setBuildVolume(dimensions);

      expect(objectsManager.buildVolume?.x).toBe(100);
      expect(scene.children.some((child) => child.name === 'BuildVolume')).toBe(true);
    });

    test('setBuildVolume replaces an existing volume', () => {
      objectsManager.setBuildVolume(dimensions);
      const first = objectsManager.buildVolume;

      objectsManager.setBuildVolume({ x: 200, y: 200, z: 100, smallGrid: true });

      expect(objectsManager.buildVolume).not.toBe(first);
      expect(objectsManager.buildVolume?.x).toBe(200);
      expect(scene.children.filter((child) => child.name === 'BuildVolume')).toHaveLength(1);
    });

    test('setBuildVolume without dimensions removes the volume', () => {
      objectsManager.setBuildVolume(dimensions);

      objectsManager.setBuildVolume();

      expect(objectsManager.buildVolume).toBeUndefined();
      expect(scene.children.some((child) => child.name === 'BuildVolume')).toBe(false);
    });

    test('the build volume survives a geometry reset', () => {
      objectsManager.setBuildVolume(dimensions);
      const volume = objectsManager.buildVolume;

      objectsManager.reset();

      expect(objectsManager.buildVolume).toBe(volume);
      expect(scene.children.some((child) => child.name === 'BuildVolume')).toBe(true);
    });

    test('dispose removes the build volume from the scene', () => {
      objectsManager.setBuildVolume(dimensions);

      objectsManager.dispose();

      expect(objectsManager.buildVolume).toBeUndefined();
      expect(scene.children.some((child) => child.name === 'BuildVolume')).toBe(false);
    });
  });

  describe('bounding box', () => {
    function createBounds(): BoundingBox {
      const bounds = new BoundingBox();
      bounds.update(0, 0, 0);
      bounds.update(10, 20, 5);
      return bounds;
    }

    function meshesInScene(): number {
      return scene.children.filter((child) => child.name === 'bounding-box').length;
    }

    test('updateBoundingBox creates a hidden mesh when no color is set', () => {
      objectsManager.updateBoundingBox(createBounds());

      expect(objectsManager.boundingBoxMesh?.visible).toBe(false);
      expect(meshesInScene()).toBe(1);
    });

    test('updateBoundingBox draws the box at the model min corner in the configured color', () => {
      objectsManager.setBoundingBoxColor(new Color(0x00ff00));

      objectsManager.updateBoundingBox(createBounds());

      const mesh = objectsManager.boundingBoxMesh;
      expect(mesh?.visible).toBe(true);
      expect((mesh?.material as LineBasicMaterial).color.getHex()).toBe(0x00ff00);
      expect(mesh?.position.x).toBe(0);
      expect(mesh?.position.y).toBe(0);
    });

    test('updateBoundingBox ignores invalid bounds', () => {
      objectsManager.updateBoundingBox(new BoundingBox());

      expect(objectsManager.boundingBoxMesh).toBeUndefined();
    });

    test('updateBoundingBox reuses the mesh while the bounds are unchanged', () => {
      const bounds = createBounds();
      objectsManager.updateBoundingBox(bounds);
      const first = objectsManager.boundingBoxMesh;

      objectsManager.updateBoundingBox(bounds);

      expect(objectsManager.boundingBoxMesh).toBe(first);
      expect(meshesInScene()).toBe(1);
    });

    test('grown bounds rebuild the mesh', () => {
      const bounds = createBounds();
      objectsManager.updateBoundingBox(bounds);
      const first = objectsManager.boundingBoxMesh;

      bounds.update(50, 60, 40);
      objectsManager.updateBoundingBox(bounds);

      expect(objectsManager.boundingBoxMesh).not.toBe(first);
      expect(meshesInScene()).toBe(1);
    });

    test('setBoundingBoxColor recolors and toggles the existing mesh in place', () => {
      objectsManager.updateBoundingBox(createBounds());
      const mesh = objectsManager.boundingBoxMesh;

      objectsManager.setBoundingBoxColor(new Color(0xff00ff));

      expect(objectsManager.boundingBoxMesh).toBe(mesh);
      expect(mesh?.visible).toBe(true);
      expect((mesh?.material as LineBasicMaterial).color.getHex()).toBe(0xff00ff);

      objectsManager.setBoundingBoxColor(undefined);

      expect(mesh?.visible).toBe(false);
    });

    test('the bounding box survives a geometry reset', () => {
      objectsManager.updateBoundingBox(createBounds());
      const mesh = objectsManager.boundingBoxMesh;

      objectsManager.reset();

      expect(objectsManager.boundingBoxMesh).toBe(mesh);
      expect(meshesInScene()).toBe(1);
    });

    test('dispose removes the bounding box from the scene', () => {
      objectsManager.updateBoundingBox(createBounds());

      objectsManager.dispose();

      expect(objectsManager.boundingBoxMesh).toBeUndefined();
      expect(meshesInScene()).toBe(0);
    });
  });

  describe('group orientation', () => {
    test('groups are rotated to match coordinate system', () => {
      const expectedRotation = -Math.PI / 2;

      const extrusionEuler = objectsManager.extrusionsGroup.rotation;
      const travelEuler = objectsManager.travelMovesGroup.rotation;

      expect(extrusionEuler.x).toBeCloseTo(expectedRotation, 5);
      expect(travelEuler.x).toBeCloseTo(expectedRotation, 5);
    });
  });
});

/** The flat position buffer three.js interleaves the segment endpoints into. */
function positionsOf(lines: LineSegments2): Float32Array {
  return lines.geometry.attributes.instanceStart.data.array as Float32Array;
}

function colorsOf(lines: LineSegments2): Float32Array {
  return lines.geometry.attributes.instanceColorStart.data.array as Float32Array;
}

/** A three-point extrusion path tagged with the layer it belongs to. */
function layerPath(layerIndex: number): Path {
  const path = createTestPath();
  path.layerIndex = layerIndex;
  return path;
}

function createTestPath(): Path {
  const path = new Path(PathType.Extrusion, 0.6, 0.2, 0);
  path.addPoint(0, 0, 0);
  path.addPoint(10, 0, 0);
  path.addPoint(10, 10, 0);
  return path;
}
