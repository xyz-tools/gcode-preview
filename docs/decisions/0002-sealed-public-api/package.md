# Sealed: the package

How `gcode-preview` is imported, before any class is touched.

- The package is ESM-only (`"type": "module"`, `"sideEffects": false`). There
  is no UMD build and no browser global.
- It has two package paths: `gcode-preview` and `gcode-preview/package.json`.
  Deep imports such as `gcode-preview/dist/…` are not part of the contract.
- The root path resolves to `dist/gcode-preview.es.js`, typed by
  `dist/gcode-preview.d.ts`.
- There is no default export.
- TypeScript consumers are supported under `node16`, `nodenext` and `bundler`
  module resolution.

The root path exports exactly these names:

```ts
// values
export { GCodePreview, SceneManager, Parser, Job, GCodeCommand };

// types
export type { GCodePreviewOptions, SceneManagerOptions };
```

| Export                | Contract                               |
| --------------------- | -------------------------------------- |
| `GCodePreview`        | [gcode-preview.md](gcode-preview.md)   |
| `GCodePreviewOptions` | [gcode-preview.md](gcode-preview.md)   |
| `SceneManager`        | [scene-manager.md](scene-manager.md)   |
| `SceneManagerOptions` | [scene-manager.md](scene-manager.md)   |
| `Parser`              | [parser.md](parser.md)                 |
| `GCodeCommand`        | [parser.md](parser.md)                 |
| `Job`                 | [job.md](job.md)                       |

`three` is a regular dependency and its types appear in sealed signatures.
The supported range (`>=0.166.0 <0.186.0` when this was written) lives in
`package.json` and moves with three.js releases; it is not sealed here.

Part of [0002](../0002-sealed-public-api.md).
