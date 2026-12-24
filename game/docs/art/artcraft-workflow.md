# ArtCraft visual artwork workflow

This project uses the ArtCraft team's **VectorCraft 0.11.0** as an offline authoring and rendering tool for 20 ability symbols, seven animated combat sheets, nine regional floors, a shared metal material and three transparent UI plates. The asset manifest owns every runtime path. Combat rules, cooldowns, targeting and damage remain owned by the game engine.

The project-original sources, recipes and briefs live in private `reference/source-assets/overload/artcraft/{abilities,combat,environments,ui}/`. Public scripts describe the pipeline and paths; they contain no vector artwork, source masters or embedded image data.

## Install the pinned CLI

From the repository root on Windows x64:

```powershell
pwsh -File game/scripts/artcraft/install-vectorcraft.ps1
```

The installer downloads the [official portable release](https://github.com/storytold/vectorcraft/releases/tag/v0.11.0), verifies the archive SHA-256 in `scripts/artcraft/toolchain.json`, extracts into a new local staging directory, and verifies the executable hash before use. Installation stays under repository-local `.codex-tools/artcraft/`. It is idempotent and refuses to replace an unexpected existing installation. It does not configure PATH, the registry or MCP.

The pinned archive is `vectorcraft-0.11.0-windows-x64-portable.zip`, SHA-256 `699a2a257819b7c8a064839b594dc81653a59cc6d10fde5496aae6f1dd294728`. This digest is published in the [official release assets](https://github.com/storytold/vectorcraft/releases/expanded_assets/v0.11.0). The executable hash was measured from that verified archive. Update both pins deliberately when changing versions; a different executable is refused even when passed explicitly.

## Plan, build and verify

From `game/`:

```powershell
npm run artcraft:plan
npm run artcraft:build
npm run artcraft:check
```

`--dry-run` lists the exact manifest-owned jobs without writing files or requiring the CLI. The build accepts `--cli C:/path/vectorcraft-cli.exe` or `VECTORCRAFT_CLI`; otherwise it finds the pinned local install. The explicit CLI path still must match the pinned executable hash.

For each icon, the builder invokes:

```text
vectorcraft-cli.exe run --in <source.svg> --export <editable.vectorcraft> --export <runtime.png> --scale 1
```

The CLI prints one JSON result for the open and each export. The builder rejects nonzero exits, stderr, malformed/incomplete JSON results, and any warning/error field. It validates the 20 IDs, exact manifest destinations, self-contained SVG inputs, RGBA PNG header/dimensions/chunk completeness and file-size budget. Source paths and destination parents cannot escape the game directory through traversal or symlinks.

All renders first go under `tmp/artcraft-abilities/run-*/`. Original SVGs are never rewritten. Only after every icon passes validation and all source hashes are rechecked does publication begin. Editable native documents go under the private source directory's `native/` subdirectory; PNGs go to `public/assets/overload/ui/abilities/`. A publication failure restores earlier outputs from retained staging backups. Concurrent builds are unsupported; run a single build at a time.

The private `provenance.json` records source, editable-document and runtime hashes, renderer/archive identity and pipeline/configuration hashes. `qa/artcraft-abilities/report.json` records the result and per-icon CLI output; failed batch logs remain in staging. `--check` verifies provenance and current source/native/runtime hashes **without requiring the CLI**. Changing the build script or toolchain invalidates the checkpoint and requires regeneration.

A clean public clone requires the authorized private SVG/native/runtime/provenance files restored before checking or building. Never fix missing inputs by weakening runtime ownership checks. Follow `docs/public-repository-assets.md`: source masters, native documents, generated icons, provenance, QA captures and staging remain private; no `git add -f`.

## Combat, environments and UI

The original commands above retain their twenty-symbol scope. The aggregate commands run each pipeline sequentially:

```powershell
npm run artcraft:visuals:plan
npm run artcraft:visuals:build
npm run artcraft:visuals:check
```

Combat derivatives also require Python with Pillow; set `ARTCRAFT_PYTHON` to an explicit interpreter if needed. `build-combat-art.mjs` invokes the existing canonical `build-performance-assets.py` cell-isolated resize function. Full and performance sheets keep the same keys and 8-column grids; only the selected profile is preloaded. There are six 2048×1024 sheets (four rows) and one 1024×256 impact sheet (two rows), with half-size performance counterparts. Their 208 temporal cells include character-specific energy shapes; they are not 208 independent character animation poses.

The selected AEGIS weapon and actual sortie party determine which new sheets load. Eight earlier ability sheets remain owned by `RETAINED_ABILITY_ARTWORK_ASSETS` and intact on disk, but do not enter battle preload. Existing pooled sprites and simulation lifetimes drive presentation; damage, cooldown and enemy warning geometry retain their engine authority.

`ARTCRAFT_ENVIRONMENT_PATHS` supplies nine 1024px regional decks and one 512px machined metal image directly to Three. Only the current deck and shared metal are decoded for a scene. Route and boss UV variants share images, use a consistent world scale and release fallback GPU allocation once before uploading a differently sized image. Procedural materials survive loading failures. Shallow relief, regional trims and optional surface details add depth; performance mode hides the optional details. No independent animation loop or per-frame texture upload is introduced.

`ARTCRAFT_UI_PATHS` supplies three transparent PNG plates to DOM CSS variables. Title, saves, lobby, roster, briefing, settings, combat and defense reuse engraved panels, frames and action rails while retaining responsive geometry, readable Korean labels and current status semantics. High-contrast mode removes the decorative plates. These textures are never Phaser-preloaded.

Each family retains private SVG sources, native `.vectorcraft` files and hash provenance. Full visual builds are sequential collections of validated publication units, not one transaction spanning all families; on failure, resolve the failing stage and rerun. Missing private sources must be restored, never synthesized from public pipeline code.

## Review in the game

With Vite running, [the complete visual review](http://127.0.0.1:4174/tools/artcraft-visual-review.html) shows actual animated runtime sheets, all nine materials and the UI plates. It is a local authoring page, not a production menu.

With the local Vite server running, open [the ability review](http://127.0.0.1:4174/tools/ability-art-review.html). It mounts the actual runtime component for all 20 symbols at 24, 32, 48 and 64 pixels and lets you inspect image-error fallbacks. The page and JSX stay under `tools/`; they are not production entry points.

`npm run artcraft:verify-ui` checks the real game at desktop and 390px portrait sizes using isolated saves and the existing Playwright/Edge setup. It compares roster and combat images for all five kits, validates nine-region progress, active health names, image failure/recovery, live tag, locked states, cooldown pause and reduced motion. Set `ARTCRAFT_QA_URL`, `PLAYWRIGHT_PATH` and `EDGE_PATH` to override the local defaults. Screenshots and the final `evidence.json` stay private under `qa/artcraft-ui/`.

The current 20 PNGs total 40,281 bytes. They have real transparent padding and do not enter the Phaser preload groups. Desktop retains the centered high-contrast key overlay required by the existing combat layout; the full symbol is clearest in the roster and touch interface.

`npm run artcraft:verify-visuals` checks nine routes and posed boss-room transitions, real casts for five kits, performance textures, portrait/landscape rendering, material failure fallback, context restoration and cleanup. `npm run artcraft:verify-skin` checks title/save/lobby/settings/map/briefing/defense at three viewport shapes. Evidence stays in private `qa/artcraft-visuals/` and `qa/artcraft-ui-skin/`. Posed scene transitions are rendering evidence, not campaign-clear or gameplay balance evidence.

## Scope and upstream references

VectorCraft exposes both a headless CLI and an MCP server for AI agents; no generative-image account, API key or network call is needed to render these project-original vector assets. The [CLI source](https://github.com/storytold/vectorcraft/blob/v0.11.0/apps/vectorcraft-cli/src/main.rs) defines command syntax, and the [MCP documentation](https://github.com/storytold/vectorcraft/blob/v0.11.0/docs/mcp.md) documents command discovery and scoped read/write roots. This project uses direct headless CLI calls and does not mutate the user's MCP settings.

[PhotoCraft 0.9.0](https://github.com/storytold/photocraft/releases/tag/v0.9.0) also offers an agent-ready CLI for PSD/raster processing and batch actions. It is a future option for raster workflows; the current visual pipeline does not depend on it.

VectorCraft is [MIT OR Apache-2.0](https://github.com/storytold/vectorcraft/tree/v0.11.0#license-and-credits). Its bundled assets, fonts and ArtCraft branding have their own terms. This integration distributes no upstream binaries, fonts, example artwork or logos in the game. Generated visuals use the project's private SVG designs and approved project artwork. Package licences stay beside the local tool.
