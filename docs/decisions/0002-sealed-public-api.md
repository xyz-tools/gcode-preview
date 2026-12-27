# The public API is sealed at 3.0

**What:** From 3.0.0, the public API is what the contract files in
[`0002-sealed-public-api/`](0002-sealed-public-api/) list, and nothing else.
Within 3.x a sealed member is not removed, renamed or narrowed. Breaking one
waits for the next major, and until then the old form stays as a `@deprecated`
alias. Adding to the surface is a minor release. Anything not listed is
internal, even where the published `.d.ts` shows it, and can change in any
release.

**Why:** The published types show far more than we mean to support: ten
classes beyond the five exports, and interpreter and rendering hooks on the
exports themselves. Without a written line, every visible member becomes a
promise the first time someone depends on it.

**Impact:** We keep the freedom to rework how paths are built, how the
interpreter drives a `Job`, and which three.js objects a `SceneManager` holds,
without a major release. The cost is that a consumer relying on one of those
has no guarantee, and that offering something new means adding it on purpose.

`src/__tests__/public-api.ts` and `public-api.test-d.ts` enforce the sealed
surface. Until 3.0.0 is tagged, a PR that changes the surface updates the
contract files with it. After the tag they are a baseline and are not edited:
additions are pinned in those tests, and breaking a sealed member takes a
record that replaces this one.

See #402.

## Contract

- [package.md](0002-sealed-public-api/package.md): how the package is imported, and what it exports
- [gcode-preview.md](0002-sealed-public-api/gcode-preview.md): `GCodePreview`, `GCodePreviewOptions`
- [scene-manager.md](0002-sealed-public-api/scene-manager.md): `SceneManager`, `SceneManagerOptions`
- [parser.md](0002-sealed-public-api/parser.md): `Parser`, `GCodeCommand`, metadata
- [job.md](0002-sealed-public-api/job.md): `Job`, paths, layers, state
- [not-sealed.md](0002-sealed-public-api/not-sealed.md): what the types show that is outside the contract
