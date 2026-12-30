# smartL3arn

A local-first learning app with flashcards, FSRS-5 spaced repetition, guided learning paths and optional OpenRouter evaluation. Built with Vue 3, TypeScript, Pinia and Vite; the shared renderer runs in Electron, a browser and Capacitor iOS/Android apps.

The interface supports German, English and the system language. Learning data stays local to each installation; there is no automatic cloud sync. OpenRouter is optional and available in macOS/Windows Electron and native mobile apps. The browser evaluates locally.

## Start from source

Use **Node.js 22.12 or newer** and npm. Electron requires a desktop session.

```sh
npm ci
npm run dev            # browser development server
```

To build the web bundle and launch Electron:

```sh
npm run coding:prepare  # first production build: download and verify public runtimes
npm start
```

The runtime preparation is required before the first production web build. Generated runtimes live in ignored `build/coding-runtime/`. If `web-dist/` already exists, `npm run start:electron` launches Electron without rebuilding.

## Learn with smartL3arn

- **Flashcards:** create decks or import JSON/TXT/CSV. Standard Study reviews one deck; Smart Study combines selected decks with typed recall, confidence checks, optional explanations and timers.
- **Tasks:** text, calculations, choice, true/false, cloze, matching and ordering. Free text is self-assessed locally; structured tasks and optional AI provide content feedback. Ratings remain manual, including when a result highlights a recommendation.
- **Learning paths:** source-based lessons, worked examples, guided practice, self-check rounds and delayed reviews. Optional coding tasks run in local restricted runtimes.
- **Data:** JSON preserves task definitions and learning progress. CSV/TXT are text exchange formats. Use **Export All** for a complete library backup.

Start with the [study guide](docs/study-guide.md) or import the [task example deck](docs/task-types.example.json) / [learning-path example](docs/learning-path.v3.example.json).

## Documentation

[Documentation index](docs/README.md) lists current guides, authoring prompts, examples and historical reports. README and operational guides are English; task formats, authoring prompts and review reports are primarily German.

| Topic | Guide |
| --- | --- |
| Study, result comparison and shortcuts | [Study guide](docs/study-guide.md) |
| Import/export, storage and recovery | [Data guide](docs/data.md) |
| API keys, models, limits and diagnostics | [OpenRouter](docs/openrouter.md) |
| Builds, native projects, tests and UI review | [Development and releases](docs/development.md) |
| Task formats, generation and tolerances | [Aufgabentypen](docs/task-types.md) |
| Review scheduling and practice rules | [Lernregeln](docs/learning-policy.md) |
| Generate cards / update a deck / create a path | [Cards](docs/flashcard-prompt.md) · [Updates](docs/flashcard-update-prompt.md) · [Paths](docs/learning-path-prompt.md) |

## Build and verify

```sh
npm test                    # Node service tests and Vitest
npm run typecheck
npm run build:web
npm run release:check       # source versions, native lock, runtime pins and production policy
npm run test:ui-review -- --quick
```

Desktop release commands are `npm run build`, `build:win` and `build:all`. **Each prepares a new patch version and native build number.** Mobile projects open through `npm run ios` or `npm run android`; use `release:ios` / `release:android` for sync plus release checks. See the [build guide](docs/development.md#building-distributables) before packaging.

API keys are excluded from builds by default. Enter a personal key in the app. Explicitly opted-in key-bearing private builds must stay local; the artifact checker rejects embedded credentials. Signing is not configured, and the prepared Electron fuses are not activated automatically. See [private-build policy](docs/openrouter.md#private-builds).

## Project map

| Path | Responsibility |
| --- | --- |
| `src/` | Vue views/components, stores, domain logic, storage/native adapters and i18n |
| `shared/` | Cross-platform validation, task generation, paths, coding and rubrics |
| `main.js`, `preload.js`, `electron/` | Electron main process, narrow renderer bridge and services |
| `ios/`, `android/` | Capacitor projects |
| `scripts/` | Build preparation, release validation, runtime preparation and UI checks |
| `build/` | Public app assets; offline runtimes are generated and ignored |
| `docs/` | Guides, formats, prompts, examples and review history |

Native builds require the platform toolchains described in the development guide. Linux release behavior and real-device coverage should not be inferred from Electron screenshots or a successful web build. Historical test results are recorded as dated evidence, not current release guarantees.
