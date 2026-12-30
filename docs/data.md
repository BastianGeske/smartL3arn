# Data, import and export

[Documentation index](README.md) · [Study guide](study-guide.md)

## Import formats

### JSON

Three shapes are accepted by **Import JSON** on Home.

**1. Deck object** (recommended; matches the export format):

```json
{
  "name": "Spanish Vocabulary",
  "cards": [
    { "front": "casa",   "back": "house" },
    { "front": "perro",  "back": "dog"   },
    { "front": "libro",  "back": "book"  }
  ]
}
```

**2. Bare array of cards** (deck name is derived from the filename):

```json
[
  { "front": "casa",  "back": "house" },
  { "front": "perro", "back": "dog"   }
]
```

**3. Full backup** (from **Export All**): an object with a `decks` array. Every deck is restored with its cards, stats, and sessions. See [Export formats](#export-formats).

**Card object fields**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `front` | string | yes | - | Question side |
| `back` | string | text cards | derived for structured tasks | Reference answer for legacy/free-text/formula content without a generated solution |
| `task` | object | no | text card | Typed question and solution configuration; see [task types](task-types.md) |
| `id` | string | no | generated | Valid, unique IDs are retained in all three JSON shapes; missing, invalid, or duplicate IDs are regenerated |
| `interval` | number | no | `0` | Days until next review |
| `repetitions` | number | no | `0` | Successful review streak |
| `easeFactor` | number | no | `2.5` | Legacy SM-2 ease (kept for compat) |
| `dueDate` | string | no | today | ISO date `YYYY-MM-DD` |
| `stability` | number | no | unset | FSRS stability for a reviewed card |
| `difficulty` | number | no | unset | FSRS difficulty |
| `lastReview` | string | no | unset | Last review date, `YYYY-MM-DD` |

Cards require a non-empty `front` of at most 20,000 characters. Legacy and text tasks also require a non-empty `back` of at most 20,000 characters. Structured tasks can derive `back` from their declared solution. Invalid card data, unknown task types, or invalid task configurations reject the import rather than silently skipping cards. Unknown card fields are ignored. Valid, unique card IDs are retained in deck objects, full backups, and bare arrays; missing, invalid, or duplicate IDs are regenerated. Deck objects and full backups restore `cardStats`, including the mapping when duplicate or invalid card IDs are repaired. Restoring to an empty library retains valid, unique deck IDs. Importing into a populated library creates additional decks with fresh IDs.

For structured tasks, `task` defines the correct solution and the importer regenerates readable `back` content from it. Put solution explanations in `task.explanation` and calculation working in `task.solutionSteps`; text tasks (`short_text` / `long_text`) continue to use `back` as the reference answer. Single-deck, supplement and text imports are limited to 10 MiB. Full-library JSON backups support 100 MiB, at most 100,000 cards in total and 1,000 decks.

Optional deck-level `cardStats`, `sessions`, and `smartSessionSeq` are restored from deck objects and full backups. This retains review/failure statistics, elaborations, extra-practice flags, and learning history alongside the card scheduling fields.

To revise an existing deck, open it and choose **Deck actions → Update / add via JSON**. Supply a card array or a single object with a `cards` array. Entries match by `id`, or by exact `front` when no ID is supplied. Existing entries may omit unchanged fields; new entries require `front` and either a text `back` or a structured task that supplies the solution. Provided content replaces the corresponding field, and a provided `task` replaces the whole task definition (`null` removes it). Unmatched entries become new cards. Review the before/after preview, then choose **Apply changes**. Updates preserve scheduling, statistics and deck history; additions start fresh. It deletes a card only for an explicit `{"id": "…", "delete": true}` entry, including its learning state; omitted cards are kept. It never imports learning history. Ambiguous or duplicate targets reject the whole file. Full backups still belong to the Home import. See the [guide and example](json-supplements.md).

For AI-generated updates, use the standalone **[German update prompt template](flashcard-update-prompt.md)** with the existing deck’s JSON export and your requested changes. It preserves IDs for updates, omits IDs for additions, and outputs only changed or new cards. Import the result inside the existing deck through **Update / add via JSON**; if it returns `{"cards":[]}`, there is nothing to import.

### Authoring prompts

The complete, copyable **[German flashcard prompt template](flashcard-prompt.md)**
describes the supported task schema and importer.
Replace its placeholders with your material, learning goal, card count, and local
or AI evaluation preference. Save the generated JSON as a UTF-8 `.json` file and
use **Import JSON** on Home.

The template covers all nine task types and the four calculation formats, including
text/numeric cloze alternatives, explicit accepted units, justified rounding
tolerances, LaTeX, reference working steps, and structured explanations. It asks for
a suitable mix based on the material rather than forcing every type into each deck.
The [54-run prompt comparison](prompt-quality/README.md) records the six synthetic source cases and frozen outputs.
It chooses an independently assessable learning goal before selecting a task type,
keeps unrelated facts in separate cards, and includes a final quality review.
See [task types and quality hints](task-types.md#qualitätshinweise-und-einzelkarten) for editor/import guidance and controlled splitting of matching cards.
Its examples use actual JSON objects rather than pseudo-values such as `"text" or "number"`.

To use interactive answer controls, enable **Typed recall** in **Smart Study**.
Confidence checks, why-prompts, interleaving, timers, and evaluation mode are session
settings configured in the app, not fields that the generation prompt can import.
Interleaving requires selecting multiple decks; generate separate topic decks when
that fits the material. The standard study mode still displays structured questions
and their solutions.

See **[task types and JSON examples](task-types.md)** for the complete format
and **[the importable example deck](task-types.example.json)** for all formats.

### TXT and CSV

App CSV exports begin with `#smartL3arn-csv:1`. This marker makes spreadsheet-protection apostrophes reversible, including literal apostrophes in the original text. Unmarked external or older CSV keeps its apostrophes. More than two columns is an import error rather than silent truncation.

Both **Import TXT / CSV** entry points (Home or inside a deck) use the same parser.

**Rules**

- Two columns: `front`, `back`.
- Delimiter is auto-detected: if the first non-empty, non-comment line contains a tab outside quoted fields, tab is used; otherwise comma.
- CSV quoting starts only at the beginning of a field (after optional whitespace). A quote inside ordinary text, such as `Convert 6" to centimetres`, is literal and does not hide a following tab separator. Unmarked tab-delimited imports preserve quotes unchanged. Anki files with a leading `#separator:Tab` directive support quoted fields.
- Lines starting with `#` are treated as comments and skipped outside quoted CSV fields. Quoted content, including lines starting with `#`, is preserved.
- Empty lines are skipped outside quoted CSV fields.
- For CSV, fields containing comma, quote, or newline must be wrapped in double quotes. Literal double quotes inside a quoted field are escaped by doubling them (`""`), per RFC 4180.
- An optional first row containing exactly `front,back` (or their tab-delimited equivalents) is recognized as a header, ignoring case and surrounding whitespace. Later rows with these values remain cards. A leading UTF-8 BOM is accepted.
- Quoted fields can contain LF, CRLF, or CR line breaks. An unclosed quoted field rejects the whole import with an error; no partial deck is imported.

**TXT example (tab delimited)**

```
# Spanish vocabulary
casa	house
perro	dog
libro	book
hola	hello
```

**CSV example (comma delimited)**

```csv
front,back
casa,house
"Hola, ¿qué tal?","Hi, how are you?"
"He said ""hi""","Said hello"
perro,dog
"Name both stages","First stage
Second stage"
```

Imports made via **Home > Import TXT / CSV** create a new deck named after the file (underscores become spaces, extension stripped). Imports via **Browse > Import TXT / CSV** append cards to the currently open deck.

## Export formats

Per-deck exports live in the **Browse** view; a full backup of every deck lives on **Home**.

- **Export JSON** (Browse) writes the full deck object as `<deck_name>.json`. Re-import preserves task definitions, scheduling state, card IDs, card statistics, elaborations, extra-practice flags and session history; the deck receives a new ID when added to a populated library.
- **Export CSV** (Browse) writes two columns (`front`, `back`) with a header as `<deck_name>.csv`. Re-import recognizes the header and preserves multiline content. Structured tasks are flattened into readable questions and solutions; re-import creates text cards. Task definitions and scheduling state are not exported.
- **Export TXT** (Browse) writes Anki-compatible tab-delimited `front<TAB>back`, one note per line, as `<deck_name>.txt`. LF, CRLF, and CR line breaks inside a field become `<br>` (Anki renders HTML), literal tabs become spaces, and quotes are kept. Structured tasks are flattened into readable questions and solutions; interactive task definitions are not retained. When a question starts with `#`, the export uses Anki separator and HTML directives with quoted fields to preserve it on re-import. Import directly in Anki via *File > Import*.
- **Export All** (Home) writes every deck — with cards, per-card stats, and session history — as a single `smartL3arn_backup_<date>.json`. Re-import it with **Import JSON** on Home to restore the whole collection.

On Windows/macOS (Electron) and in a browser, exports download as a file. On iOS/Android the file is written to the app cache and the native **share sheet** opens, so you can save it to Files, Drive, email, etc. (via `@capacitor/filesystem` + `@capacitor/share`).

## Data storage

| Context | Location |
|---|---|
| Electron, macOS | `~/Library/Application Support/smartl3arn/ankiweb_data.json` |
| Electron, Windows | `%APPDATA%/smartl3arn/ankiweb_data.json` |
| Electron, Linux (not release-tested) | `~/.config/smartl3arn/ankiweb_data.json` |
| Browser only | IndexedDB database `smartL3arn` |
| iOS / Android (Capacitor) | WebView IndexedDB database `smartL3arn` |

Browser and mobile installations import their existing `ankiweb_v1` library on first load.

Other persisted keys:

| Key | Purpose |
|---|---|
| `ankiweb_smart_config` | Smart Study preferences (selected decks, toggles, duration, evaluation mode) |
| `ankiweb_dark` | Dark mode flag (`"1"` or `"0"`) |
| `smartl3arn_language` | Language preference (`system`, `de`, or `en`) |
| `ankiweb_smart_pomodoro_break_until` | Timestamp until which a Pomodoro break remains active |

Electron also keeps these files in its user-data directory:

| File | Purpose | Included in deck exports? |
|---|---|---|
| `ankiweb_data.json` | Decks, cards, scheduling, statistics, and sessions | Yes, through deck JSON or Export All |
| `openrouter-key.bin` | Encrypted key saved in the app | No |
| `api-usage.jsonl` | Local AI usage metadata | No |
| `openrouter-debug.jsonl`, `openrouter-debug.jsonl.1` | Rotating connection diagnostics; export separately from API Usage | No |
| `ai-limits.json` | Local AI request limits | No |

Development credentials are described in [OpenRouter configuration](openrouter.md). Packaged Electron ignores runtime `.env` keys. Decks are local to each app/browser installation; there is no automatic synchronization between Electron, browser, and mobile storage. Use **Export All** and **Import JSON** to transfer decks and learning data. Import into an empty library to retain the original deck IDs, or into a populated library to add copies.

A one-time migration in `main.js` copies data from the pre-rename `Anki Web` userData folder into the new `smartL3arn` folder on first launch.

The on-disk shape mirrors the in-memory state:

```json
{
  "decks": [
    {
      "id": "abc123def",
      "name": "Spanish",
      "smartSessionSeq": 2,
      "cards": [
        {
          "id": "card123",
          "front": "casa",
          "back": "house",
          "interval": 4,
          "repetitions": 3,
          "easeFactor": 2.5,
          "dueDate": "2026-06-01",
          "stability": 4.21,
          "difficulty": 5.3,
          "lastReview": "2026-05-28"
        }
      ],
      "cardStats": {
        "card123": {
          "reviews": 5,
          "again": 1,
          "hard": 1,
          "smartNeedsPractice": true,
          "smartLastGrade": "hard",
          "smartLastReviewedSession": 2,
          "elaborations": [
            { "date": "2026-05-25", "text": "Spanish for house" }
          ]
        }
      },
      "sessions": [
        { "date": "2026-05-25", "reviewed": 12, "again": 1, "hard": 2, "good": 7, "easy": 2, "smart": true }
      ]
    }
  ]
}
```

The last 90 sessions per deck are retained for the streak indicator. The last 3 elaborations per card are retained.

## Snapshot recovery

Deck, supplement and text imports remain limited to 10 MiB; full-library backup import/export supports 100 MiB. Persisted library snapshots have a separate 100 MiB limit. On load, independent valid cards, decks and learning paths can be recovered when another record is invalid. The original snapshot is backed up before recovered data can be saved: Electron uses a sibling `*.recovery-<UUID>.json` file; browser/mobile uses a `recovery-<revision>` or `recovery-legacy` record in the IndexedDB `library` store. A notification reports skipped records. Invalid JSON, invalid root data and wholly invalid deck collections still block saving to preserve the original.

Workspaces belonging to recovered or quarantined records are protected from automatic pruning while recovery protection is present. Workspace scratch data is separate from deck exports; learning-path drafts stored inside the library are part of a full backup.
