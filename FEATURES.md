# Features

For runnable snippets of the options shown here, see
[EXAMPLES-v3.md](EXAMPLES-v3.md) (or [EXAMPLES-v2.md](EXAMPLES-v2.md) if you are
still on 2.x). For the full option reference, see the
[API docs](https://gcode-preview.web.app/docs/).

## Contents

- [Multi-color / multi-tool prints](#multi-color--multi-tool-prints)
- [Extrusion geometry: tubes vs lines](#extrusion-geometry-tubes-vs-lines)
- [Arc moves (G2 / G3)](#arc-moves-g2--g3)
- [Layer range](#layer-range)
- [Top layer and last segment highlight](#top-layer-and-last-segment-highlight)
- [Travel moves](#travel-moves)
- [Build volume](#build-volume)
- [Bounding box](#bounding-box)
- [Orthographic and perspective cameras](#orthographic-and-perspective-cameras)
- [CNC and laser toolpaths](#cnc-and-laser-toolpaths)

---

## Multi-color / multi-tool prints

Pass an array to
[`extrusionColor`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#extrusioncolor)
and each tool gets its own color. Tool changes in the G-code (`T0`, `T1`, …)
pick the color by index.

```js
const preview = new GCodePreview({
  canvas,
  extrusionColor: ['#4a9c3f', '#e0a030']
});
```

<img src="media/multicolor-1.png" width="49%" alt="Two-color tree frog, front three-quarter view"> <img src="media/multicolor-2.png" width="49%" alt="Two-color tree frog seen from above">

---

## Extrusion geometry: tubes vs lines

[`renderTubes`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#rendertubes)
`false` draws each extrusion as a flat line — fast, and fine for a quick look
at the toolpath. `true` (the default) builds real extrusion-shaped geometry
from the nozzle width and layer height, so the print looks like the object it
will become.

```js
const preview = new GCodePreview({
  canvas,
  renderTubes: false  // default: true — extrusion-shaped geometry
});
```

Lines are shaded slightly differently per layer, which gives a flat render some
depth.
[`disableGradient`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#disablegradient)
turns that off (it applies to line rendering only — tubes are never
gradient-shaded):

```js
const preview = new GCodePreview({
  canvas,
  renderTubes: false,
  disableGradient: true  // default: false — per-layer shading on lines
});
```

<img src="media/tubes-lines.png" width="49%" alt="3DBenchy drawn as flat lines"> <img src="media/tubes-tubes.png" width="49%" alt="3DBenchy drawn as extrusion tubes">

---

## Arc moves (G2 / G3)

Arcs are interpolated into segments rather than skipped or flattened into
chords you can see.
[`arcChordTolerance`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#arcchordtolerance)
controls how closely the interpolation follows the true arc — smaller means
smoother and more segments.

```js
const preview = new GCodePreview({
  canvas,
  arcChordTolerance: 0.05  // mm, the default
});
```

A single layer of a screw thread, seen straight down through the orthographic
camera — the curves are all `G2`/`G3` moves:

<img src="media/arcs-topdown.png" width="60%" alt="Top-down orthographic view of one layer of a screw thread, its concentric arc passes drawn as curves">

---

## Layer range

[`startLayer`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#startlayer)
and
[`endLayer`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#endlayer)
clip the render to a slice of the print:

```js
const preview = new GCodePreview({
  canvas,
  startLayer: 1,
  endLayer: 120
});
```

Both are also plain setters on the scene manager that re-render on assignment
(see
[`SceneManager.startLayer`](https://gcode-preview.web.app/docs/classes/scene-manager.SceneManager.html#startlayer)):

```js
preview.sceneManager.startLayer = 1;
preview.sceneManager.endLayer = 120;
```

<img src="media/layers-full.png" width="49%" alt="A vase rendered in full"> <img src="media/layers-range.png" width="49%" alt="The same vase clipped to its lower layers">

---

## Top layer and last segment highlight

[`topLayerColor`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#toplayercolor)
paints the last visible layer, and
[`lastSegmentColor`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#lastsegmentcolor)
paints the very last extrusion on it. Together they show exactly where the
nozzle is in the print.

```js
const preview = new GCodePreview({
  canvas,
  topLayerColor: '#ffffff',
  lastSegmentColor: '#ff3b30'
});
```

<img src="media/highlight.png" width="60%" alt="A cat model stopped mid-print, with the top layer in white and the last segment in red">

---

## Travel moves

Travel moves are off by default. Turn on
[`renderTravel`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#rendertravel)
(and pick a
[`travelColor`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#travelcolor))
when you're hunting for stringing or wondering why a print takes so long.

```js
const preview = new GCodePreview({
  canvas,
  renderTravel: true,
  travelColor: '#30d158'
});
```

<img src="media/travel-off.png" width="49%" alt="A cat model with travel moves hidden"> <img src="media/travel-on.png" width="49%" alt="The same model with travel moves drawn in green">

---

## Build volume

Give the
[`buildVolume`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#buildvolume)
an `x`, `y` and `z` and you get a wireframe box and a grid at the right scale.
[`smallGrid`](https://gcode-preview.web.app/docs/interfaces/build-volume.BuildVolumeDef.html#smallgrid)
adds a 1 mm grid under the 10 mm one, which helps when you're judging the size
of small parts.

```js
const preview = new GCodePreview({
  canvas,
  buildVolume: { x: 180, y: 180, z: 100, smallGrid: true }
});
```

<img src="media/buildvolume-1.png" width="49%" alt="A build volume box with the default 10 mm grid"> <img src="media/buildvolume-2.png" width="49%" alt="The same build volume with the fine 1 mm grid added">

---

## Bounding box

[`boundingBoxColor`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#boundingboxcolor)
draws a box around the printed object.

```js
const preview = new GCodePreview({
  canvas,
  boundingBoxColor: '#ff5fa2'
});
```

<img src="media/boundingbox.png" width="60%" alt="A cat model inside a pink bounding box">

---

## Orthographic and perspective cameras

[`orthographic`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#orthographic):
`true` swaps the perspective camera for an orthographic one. Parallel lines
stay parallel, which is what you want for comparing dimensions or lining a
part up against the plate.

```js
const preview = new GCodePreview({
  canvas,
  orthographic: true  // default: false — perspective camera
});
```

<img src="media/camera-perspective.png" width="49%" alt="A cat on the build plate through the perspective camera, the grid lines converging towards the back"> <img src="media/camera-orthographic.png" width="49%" alt="The same scene through the orthographic camera, every grid cell the same size">

---

## CNC and laser toolpaths

G-code that never extrudes still renders. With
[`renderTravel: true`](https://gcode-preview.web.app/docs/interfaces/gcode-preview.GCodePreviewOptions.html#rendertravel)
the whole toolpath is visible, so CNC jobs, laser cuts and pen plots work the
same way a print does. v3 also interprets the commands these files lean on and
2.x ignored — `G20`/`G21` for units, `G28` for homing, `G92` for setting
position, and the `G31`/`G38.x` probe family — so the toolpath lands where the
machine would put it.

```js
const preview = new GCodePreview({
  canvas,
  renderTravel: true,
  travelColor: '#30d158'
});
```

<img src="media/cnc-easel.png" width="49%" alt="A CNC engraving toolpath spelling CKC"> <img src="media/cnc-mach3.png" width="49%" alt="A Mach3 CNC toolpath">
