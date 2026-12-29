# Development and releases

[Documentation index](README.md) · [OpenRouter configuration](openrouter.md)

## Install and run

Requirements: **Node.js 22.12 or newer**, npm, and a desktop session for Electron. This satisfies the installed Vite and Capacitor CLI requirements.

```bash
npm ci             # install the versions recorded in package-lock.json
npm run dev        # Vite browser development server with hot reload
npm run coding:prepare # required before the first production build
npm start          # production web build, then launch Electron
```

Electron data is persisted to your OS user-data folder (see [Data storage](data.md#data-storage)). The browser development version uses IndexedDB; it does not load your Electron decks or expose OpenRouter credentials. To launch Electron without rebuilding an existing web bundle, use `npm run start:electron`.

Useful checks:

```bash
npm run typecheck  # Vue + TypeScript validation
npm test           # Electron service tests, then Vitest domain/import tests
npm run build:web  # typecheck and build; required before the Electron smoke test
npm run test:design # isolated whole-app layout checks
npm run test:smoke # hidden Electron flow test (requires a desktop session)
npm run test:tasks:ui # all answer formats in an isolated Electron profile
npm run test:quality:ui # import guidance, editing, splitting and study regression checks
```

Regression coverage includes CSV export/import, header handling and malformed CSV, JSON learning-data restoration, exact numeric answers, scheduler previews, OpenRouter timeouts, credential resolution, and API usage accounting. The smoke test uses example decks, an in-memory partition, and mocked IPC; it does not change your real deck database or call OpenRouter.

## Building distributables

```bash
npm run build      # macOS DMG targets for arm64 and x64
npm run build:win  # Windows NSIS installer + portable .exe
npm run build:all  # both
npm run build:web  # web bundle only
```

`package.json` is the shared source of the app version and `nativeBuildNumber` for Android and iOS. Each desktop release command (`build`, `build:win`, or `build:all`) runs `release:prepare` once: it increments the patch version and native build number, updates `package-lock.json`, and synchronizes Android and both iOS configurations. An optional `nextReleaseVersion` in `package.json` selects a higher stable version for the next release preparation instead of the automatic patch increment. Preparation consumes that value once; subsequent releases resume patch increments. Development and sync commands preserve the pending target. This creates no Git commit or tag. All targets in one `build:all` run share the same version and build number. Development starts, web builds and mobile copy/sync commands do not increment either value.

```sh
npm run version:sync     # copy current version/build number to Android and iOS; no increment
npm run release:prepare  # explicitly prepare the next shared version for a private mobile build
```

For a desktop package, use its normal `build` command directly; running `release:prepare` separately immediately before it would prepare another version. For several platform packages at one already-prepared version, invoke electron-builder directly after `build:web`. The preparation script validates all inputs before writing and restores changed files if a write fails. It accepts stable `major.minor.patch` versions and native build numbers from 1 to 9999.

The web bundle goes to `web-dist/`; packaged desktop releases go to `release/`. Native build prerequisites depend on the target platform; signing is not configured. The desktop/browser artwork is `build/icon.png`; electron-builder converts it to platform icon formats. See [Prism UI and app icons](#prism-ui-and-app-icons) for native icon generation.

API keys are excluded by default. [OpenRouter configuration and private-build policy](openrouter.md#private-builds) covers the explicit opt-in and key handling. Never distribute a key-bearing build.

Check unpacked desktop packages or mobile archives:

```sh
npm run check:artifacts -- /path/to/smartL3arn.app/Contents/Resources /path/to/app.ipa /path/to/app.aab /path/to/app.apk
```

The check rejects embedded credentials and environment files. Desktop checks also verify required modules and cover assets. Mobile checks inspect the native configuration resources and require `unzip`; they are not a full binary or signing audit.

To build only the Apple Silicon DMG:

```sh
npm run build -- --arm64
```

## Mobile builds (iOS and Android)

Vite creates the shared `web-dist/` bundle. Capacitor copies that same output into the native projects, so Electron, iOS, Android, and the browser use one renderer source.

Requirements:

- **iOS**: macOS with Xcode compatible with Capacitor 8. This project uses Swift Package Manager, rather than a CocoaPods project, and targets iOS 15 or newer.
- **Android**: Android Studio or command-line SDK tools with `ANDROID_HOME` set, **JDK 21**, and Android SDK 36. The project targets SDK 36 with a minimum SDK of 24.

```bash
npm run ios        # copy web assets, sync, open the project in Xcode
npm run android    # copy web assets, sync, open the project in Android Studio
```

Lower-level steps if you only need part of the pipeline:

```bash
npm run cap:copy            # version sync + Vite build + cap copy ios
npm run cap:sync            # cap:copy + cap sync ios
npm run cap:copy:android    # version sync + Vite build + cap copy android
npm run cap:sync:android    # cap:copy:android + cap sync android
```

Native projects live in `ios/` and `android/`; Capacitor config is `capacitor.config.json` (appId `com.smartl3arn.app`, webDir `web-dist`).

Both mobile preparation commands synchronize the existing app version and build number. Always run the full Capacitor sync after changing plugins; a direct native build cannot generate Capacitor's missing plugin registration files. The iOS target includes `PrivacyInfo.xcprivacy` for Filesystem's file-timestamp API reason (`C617.1`).

Android's device test starts `MainActivity`, checks the package ID and native Filesystem/Share/StatusBar registration, and waits for the Vue library to render. After `npm run cap:sync:android`, run `./gradlew :app:assembleDebug :app:lintDebug :app:assembleDebugAndroidTest` from `android/`; with a device or emulator connected, run `./gradlew :app:connectedDebugAndroidTest`. Android icons include a monochrome card fan; the launch screen uses one XML background and centered icon across densities.

**Status bar / safe area.** The native status bar is handled through `src/services/native.ts`, which disables WebView overlay and synchronizes its color/style with the active theme. The same code path applies on Android.

## Project layout

```
.
├── main.js                 # Electron main process and async data IPC
├── preload.js              # safe contextBridge for renderer persistence
├── electron/               # OpenRouter client, credential resolution, usage journal, tests
├── docs/                   # German task formats, prompts, examples and review reports
├── shared/                 # cross-platform validation, generation, paths, coding and rubrics
├── index.html              # Vite entry page
├── style.css               # shared design system and responsive styles
├── src/
│   ├── components/         # reusable Vue UI components and dialogs
│   ├── views/              # route-level library, learning paths, study, preferences and usage screens
│   ├── stores/             # Pinia stores for data, settings, UI, and study sessions
│   ├── domain/             # shared FSRS, queues, dates, answer comparison, parsing, and types
│   ├── services/           # storage adapters, native APIs, and import handling
│   ├── i18n/               # German/English catalogs and reactive locale helpers
│   ├── App.vue
│   ├── main.ts
│   └── router.ts
├── build/
│   ├── icon.png            # desktop/browser application icon
│   └── design/             # deck covers, Kartenfächer artwork and asset notes
├── scripts/
│   ├── smoke-electron.cjs  # isolated end-to-end renderer smoke test
│   ├── design-preview-electron.cjs # example-data visual captures
│   └── generate-native-icons.swift # packages iOS/Android launcher artwork
├── .env.example            # local OpenRouter key/model configuration example
├── capacitor.config.json   # Capacitor config (webDir: web-dist)
├── web-dist/               # generated Vite bundle (gitignored)
├── ios/                    # Capacitor iOS project (Xcode)
├── android/                # Capacitor Android project (Android Studio)
├── vite.config.mts
├── tsconfig.json
├── package.json
└── README.md
```

Scheduling, queues, answer comparison, and import/export logic are shared by the browser, Electron, and Capacitor flows and covered by Vitest. Locale-aware domain helpers use the shared i18n module; platform persistence and native APIs live in services.

## Prism UI and app icons

The library, card browser, Smart Study setup, both study modes, completion and
Pomodoro screens, API usage and editor dialogs share a violet theme, macOS system
typography and coordinated light/dark surfaces. Deck covers use local artwork in
`build/design/`; they require no network requests. Existing decks need no migration.

The deck menu offers **Change name & image** with 13 local cover designs (the three
originals plus ten matching additions). Selected covers persist across restarts
and JSON backup exports/imports. **Delete deck** asks for confirmation. See
[deck cover notes and generation prompts](deck-covers.md).

Action failures share a dismissible notification stack. Unresolved library saving
or loading failures remain visible; field and AI errors stay beside their existing
recovery controls. See [notification behavior and verification](notifications.md).

The Kartenfächer logo uses a transparent navigation mark and matching desktop, browser, iOS, and Android artwork. Asset notes are in [build/design/brand-kartenfaecher.md](../build/design/brand-kartenfaecher.md). On macOS, regenerate the native launcher images after changing their source artwork with:

```sh
swift scripts/generate-native-icons.swift
```

This replaces the iOS and Android icon assets. It uses the full-bleed `build/design/brand-kartenfaecher-ios.png` for the opaque 1024px iOS icon, and `build/icon.png` for Android legacy/round icons and adaptive foregrounds at all five densities. Android's adaptive background is configured separately in `android/app/src/main/res/values/ic_launcher_background.xml`.

For isolated visual captures, run:

```sh
npm run build:web
./node_modules/.bin/electron scripts/design-preview-electron.cjs
```

This uses example decks, an in-memory Electron partition and mocked IPC. It never
writes to the real deck database or sends API requests. Captures go into the ignored
`design-evidence/` directory. Optionally place the selected mockup at
`design-evidence/reference-original.png` to generate normalized side-by-side
comparisons. Add `--preview` to keep the example window open after capture.

## Local coding exercises

Run `npm run coding:prepare` once after installing dependencies. It downloads the pinned public Clang 22/WASI toolchain, builds MemFS locally, and prepares the Java 8 runtime and licences. Generated runtimes stay in ignored `build/coding-runtime/`; no credentials enter these assets. Then run `npm run build:web`.

Import `docs/coding-basics.example.json` for examples covering C17, C++17, JavaScript, TypeScript, Java 8, HTML and CSS. These are small syntax/behavior exercises: one console source file, or `index.html` plus `style.css`; no packages, frameworks or project builds. JS/TS expose `console.log`, `print`, `stdin` and `readline()`; browser/Node APIs are unavailable. HTML/CSS exercises are static and do not execute scripts, navigation, forms or external resources.

The same editor is used during guided practice, self-checks, voluntary practice and delayed reviews. Console tests compare stdin/stdout/exit status; HTML/CSS tests inspect DOM structure, text, attributes and computed styles at an 800 × 600 viewport. Expected output is visible, so passing tests is evidence for those cases, not a proof of general correctness. Add representative boundary cases when authoring tasks.

Schema 2 adds optional `activity.coding = { language, files, tests, question? }`. `activity.question` and `task` remain the local comprehension check; `coding.question` can give the separate programming instruction. `console` tests contain `id`, `stdin`, `stdout`, optional `exitCode` (default 0) and `trimEnd` (default false). Web tests use `exists`, `text`, `attribute` or `style`, a `selector`, and `expected`/`property` where applicable. Arbitrary test scripts and file paths are rejected. Schema 1 still imports; new exports use schema 2.

Understanding, successful assisted code and successful independent code are shown separately per objective. A new attempt resets the editor and assistance marker on the same task while preserving prior attempts. Tests and compiler feedback do not count as requested help. Previous AI-only checks are never converted into execution evidence.

Each console test uses a fresh worker/runtime with a 30-second compile budget, 3-second program budget, a 30-second whole-run deadline and 64 KiB output cap. C/C++ program memories and QuickJS are limited to 256 MiB; compiler WASM memories are capped individually at 512 MiB. Java uses conservative guest-allocation guards, not a strict bound on the browser process or total compiler memory. The Java compiler and class library can have substantial startup cost. Workers can be stopped or discarded on navigation. No guest gets host storage, network, app credentials or native bridges.

Native packages include the runtime assets for offline use. Browser production builds register an offline cache for public app/runtime assets; offline use is ready only after installation of that cache completes and storage quota permits it. Development mode does not install a service worker.

Validation commands:

```sh
npm run test:coding:runtime  # real local compiler/runtime probes
npm run test:coding:ui      # built app, persistence, reviews and screenshots
```

Chromium/macOS checks and Android compilation do not certify iOS, Windows, real-device behavior or a hard total-process memory limit. These remain explicit platform acceptance checks; unsupported engines report an unavailable runtime instead of substituting AI grading.

## UI review gallery

Run the visual review after UI changes:

```sh
npm run test:ui-review
npm run test:ui-review -- --quick
npm run test:ui-review -- --full
```

The command builds the current source, runs the existing view, task-format and
learning-path checks in separate temporary Electron profiles, and writes a new
`design-evidence/ui-review/<timestamp>/index.html`. Open this file in a browser.
The gallery filters by view, device, theme, viewport width and layout findings;
each screenshot opens at its original size. `report.json` contains route/device
coverage and measurements, and each suite has a `run.log`. A failed suite does
not prevent the remaining suites or the gallery from being generated. A nonzero
exit code means a failed check, missing route/device coverage, blank capture or
overflow. The gallery's filters and screenshot links are checked as part of the run.

Standard mode captures all nine routed views and the existing important states
(question, feedback, completion, errors, empty states, editors, math keyboard,
Pomodoro and learning-path practice/review) in both themes. Desktop profiles are
1280 × 900 and 2560 × 1440. Compact smartphone profiles use **models introduced
in 2021 or later**:

| Profile | Introduction | Nominal CSS viewport | Hardware reference |
| --- | --- | --- | --- |
| Apple iPhone SE, 3rd generation | 2022 | 375 × 667 | [Apple](https://support.apple.com/en-us/111866) |
| Apple iPhone 13 mini | 2021 | 375 × 812 | [Apple](https://support.apple.com/en-gb/111873) |
| Google Pixel 6a | 2022 | 412 × 915 | [Google](https://support.google.com/pixelphone/answer/7158570) |
| Samsung Galaxy S22 | 2022 | 360 × 780 | [Samsung](https://images.samsung.com/is/content/samsung/assets/sg/business/insights/galaxy-s22-series-break-the-limits-of-your-enterprise/Galaxy-S22-Series-Break-the-limits-of-your-enterprise-1.pdf) |
| Sony Xperia Ace II | 2021 | 360 × 748 | [Sony](https://www.sony.co.jp/news-release/202105/21-012/) |
| Xiaomi 12X | 2021 | 393 × 873 | [Xiaomi](https://www.mi.com/global/product/xiaomi-12x/specs/) |
| ASUS Zenfone 9 | 2022 | 360 × 800 | [ASUS](https://www.asus.com/mobile-handhelds/phones/zenfone/zenfone-9/techspec/) |

These are compact representatives, including the short iPhone SE viewport and
narrow 360px Android layouts, rather than an exhaustive ranking of all phones.
The source links document the hardware; CSS sizes are explicit layout-test
presets. Actual Android display scaling, browser bars, notches, safe areas and
software keyboards can change usable space. Electron uses Chromium, so these
captures do not replace Safari/WebKit, native iOS/Android or real-device testing.
The formula keyboard is the application's own MathLive keyboard.

Quick mode covers desktop, iPhone SE and Pixel 6a with one theme per state and a
reduced task-format set. Full mode adds a tablet, 320px stress viewport, iPhone/Pixel
landscape and 200%/400% zoom. Learning paths use the same selected device profiles;
the exhaustive task-format checks use representative 1100px and 390px viewports
to keep runtime manageable. No personal library or live AI service is used.
Screenshots show visible viewports; existing top/bottom and focused-state captures
are separately named. This is a visual inspection aid with structural checks,
not a pixel-diff baseline or a full accessibility audit. New named routes in
`src/router.ts` require captures on every selected device or coverage fails.

Profiles live in `scripts/ui-review-profiles.cjs`; scenarios remain in
`check-design-electron.cjs`, `check-tasks-electron.cjs` and
`check-learning-path-ui.cjs`. Test report/coverage handling independently with
`npm run test:ui-review:report`. Generated galleries are ignored by Git.

## Language / i18n

Open **Preferences → Language** (German: **Einstellungen → Sprache**) to choose
**System language**, **Deutsch** or **English**. Changes apply immediately and are
saved locally under `smartl3arn_language`. System language uses German for a German
system locale and English otherwise. Language changes update `html.lang`, plural
forms, date labels, number formatting and USD costs as well as visible controls,
accessibility labels, dialogs, notifications and error messages.

Translations live in `src/i18n/en.ts` and `src/i18n/de.ts`; use `t('section.key',
{ count, ... })` or `useI18n()` for new copy. Keys are checked by TypeScript and the
German catalog must contain every English key. Count-dependent messages use
`singular || plural` and `Intl.PluralRules`; interpolation is plain text, never HTML.
Use `formatNumber`, `formatCurrency`, and `formatDateLabel` for presentation.

User-entered deck names, cards and answers are preserved. Newly requested OpenRouter
feedback is requested in the selected UI language; already returned provider
feedback is not automatically translated. Preferences also contains the existing
light/dark appearance selection.


## Release checks and remaining external steps

Run `npm run release:check -- <artifact paths>` after `npm run build:web`; it checks versions without changing them, pinned runtimes, production policy and supplied desktop/mobile artifacts. `release:ios` and `release:android` sync Capacitor before opening the native project. Use `NODE_BINARY` for a non-default Node executable in Android builds.

Signing and notarization are intentionally outside this work. Electron fuses are prepared in `scripts/prepare-electron-fuses.cjs` and **not activated by packaging**. To verify the preparation, run `node scripts/prepare-electron-fuses.cjs /path/to/disposable/unsigned/app` on a copy, inspect the printed fuse wire, then run the Electron smoke/coding checks against that copy before attaching this hook to production builds. Existing ASAR integrity metadata is required.

AI key handling, request limits and incident follow-up are documented under [OpenRouter](openrouter.md).

Runtime downloads are pinned in `scripts/coding-downloads.sha256.json`; prepared outputs are pinned separately. Existing raw cache files are rechecked. To upgrade a runtime, independently fetch and inspect its upstream source, review the new input hashes, regenerate outputs and review their hashes before updating the output pin file. Do not copy hashes from a failing local cache. The LLVM source revision is fixed to commit `4e04be62628cf3cc22529c53d6ba58ad14639569`.


### Native dependency updates

Keep npm Capacitor Core/CLI/iOS/Android, `ios/App/CapApp-SPM/Package.swift` and the Xcode workspace's Swift `Package.resolved` aligned. `cap sync ios` regenerates the package specification but does not refresh the workspace lock. Resolve Swift packages for the Xcode workspace after updates. `release:check` rejects a stale Capacitor specification or lock. A native dependency fix requires rebuilding and redistributing installed apps.

### Dependency audits

Run `npm audit` for the whole toolchain and `npm audit --omit=dev` for npm runtime packages. npm does not audit the separate Swift lock. Review security overrides before changing them: `tar` is currently overridden to a newer major version because upstream build tools still request an affected major. A clean runtime audit does not establish that build tools or native packages are vulnerability-free. Do not apply `npm audit fix --force` without inspecting proposed major changes or downgrades.
