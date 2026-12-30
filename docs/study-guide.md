# Study guide

[Documentation index](README.md) · [Data and imports](data.md) · [OpenRouter](openrouter.md)

## Usage walkthrough

1. Click **New Deck**, give it a name.
2. Click **Browse** on the deck, then **+ Add Card** to add cards (or use **Import TXT / CSV** at the top to bulk-import).
3. From Home, click **Study (n)** to start a standard session, or click **Smart Study** in the header for a configurable session.
4. Press **Space** / **Enter** or click **Reveal answer**; rate the card with the four buttons, or focus a rating button with **Tab** and use keys **1**-**4**.
5. Open **Preferences** (**Einstellungen**) to change language or appearance and manage the AI key and connection. Open **API Usage** (**API-Verbrauch**) to inspect recorded AI requests.

## Guided learning paths

Open **Library → Learning Paths** and import a learning path. You can import the example JSON linked below. **Copy authoring prompt** supplies a German prompt for turning your own source material into a path. If the material is insufficient, importing the generated report shows which information the author needs. The [prompt](learning-path-prompt.md), [current example](learning-path.v3.example.json) and [JSON Schema](learning-path.schema.json) are included.

Each objective starts with an active lesson: guess first, uncover the explanation and worked example part by part, then explain the decisive step from memory and rate your confidence. Guided practice follows. A task that was only finished with its solution comes back before the self-check. Passing the self-check requires at least 80% correct without help, rounded up to the next whole task. After a failed round, learners can revisit the lesson and practice or try a new round directly. [Example with practice and self-check rounds](learning-path.rounds.example.json)

Answers that count as evidence are produced by the learner: numbers, blanks, orderings, code or an explanation in own words, rated against the reference criteria or by the optional AI. Paths with `schemaVersion: 3` do not allow choice, true/false or matching tasks in checks. Older paths still load; their choice checks ask for a free answer before the options appear, which still only proves recognition.

When every objective of a chapter is passed, a chapter test asks each one again, mixed and without help. A miss returns later with another case. The next chapter stays locked until the test is done. Objectives that need a code runtime or AI that is not available do not lock later chapters. The chapter test does not change review scheduling. It also asks up to two objectives from earlier chapters; a miss there is noted for review and locks nothing. Before seeing any check case you can skip the lesson of an objective with self-check rounds (“I know this”); the round is then the proof, and a failed round leads to the lesson.

Use the chapter sidebar on desktop or **Topics** on a narrow screen to jump to any objective. The app saves each unfinished objective’s place and keeps voluntary practice drafts separate. Earlier imports retain their single-task flow and also show detailed feedback for new answers.

The first independent pass schedules the objective for the next local day. On return, choose up to three due objectives in the path or continue the lesson. The review prefers unused reserved cases and mixes objectives across chapters. An eligible correct unaided first answer increases the FSRS interval. An objective counts as retained after independent successes on two separate later days. Incorrect or ineligible attempts retain the existing Again scheduling; retry attempts do not schedule twice. See [learning policy](learning-policy.md). The outline shows the last review result, the time since previous practice and the next due date.

Every required objective has an offline check. On macOS/Windows Electron and native iOS/Android, a written alternative can use the configured OpenRouter connection. Checking sends the current question, reference, criteria, path title and submitted answer. Every criterion needs evidence for an independent pass. Ambiguous or unavailable evaluation returns the learner to the local task with the written draft preserved; explanation-only checks have no local task, keep the draft and can be self-rated. If the model accepts an author's known wrong or incomplete example, that written variant counts as practice on this device.

**Export learning content** shares the path without personal progress. **Import → Export All** in the library includes paths, drafts and progress in the personal backup. Reimporting identical content resumes the saved version. Changed content needs a new version and has separate progress. Learners can select review cards from completed objectives and add them to a deck once. Chapter completion does not rate cards or change their review dates.

Run `node scripts/evaluate-learning-path-prompt.mjs` to validate both bundled examples for import, initial progress and round structure locally. Add `--validate=FILE` to check generated JSON against the current authoring requirements or validate a missing-material report. These local checks do not assess content accuracy. Use `--run --code-only` for seven synthetic Python code-assessment cases (alternative solution, syntax, indentation, case, hardcoding, empty input and misleading comments). This sends provider requests and does not execute code. Passing `--run` compares baseline and revised prompts on the same four synthetic sources (factual recall, a procedure, confusable concepts and missing material) using the model and API key configured in the environment. Revised generations must include guided practice and self-check rounds; legacy import compatibility alone is insufficient. The live check uses a model assessment for answer accuracy, grounding, scaffolding, leakage and transfer, and checks three written rubric probes. Authors can set `written.practiceOnly` on unreliable rubrics before sharing the path.

Learning contacts, attempt history and failed rounds now survive backup/restore. Initial passing is separate from delayed retention: reviewing explanations, solutions or voluntary tasks on the same local day prevents interval growth. Skill groups target unresolved decisions; optional contrast groups mix related objectives within the same due date. Path structure reports show missing metadata without claiming semantic validation.

Code objectives can declare `requiredEvidence: "code"`; each written check then specifies `language`. Local alternatives only check foundations. AI code assessment does not execute programs. Learners explicitly start three billable rubric probes before graded code submission; validation is tied to content and the configured model. Incorrect probes permit practice feedback only. The code editor supports Tab/Shift+Tab, preserved line indentation, and Escape followed by Tab to leave the field.

### Evaluating delayed learning

The following is a proposed study protocol, not an implemented app feature or evidence of effectiveness. For an opt-in pilot, randomly assign learners to the previous or revised flow with the same source material. Reserve two equivalent case sets outside both paths. At 7 and 30 days after the initial pass, give each group the same follow-up window (±1 and ±3 days respectively) and a previously unseen case. Record the first unaided answer before feedback, using the same answer key across groups. For each window report assigned, initially passed, returned, and independently correct counts, plus accuracy among returners. Compare both return rates and accuracy. These follow-ups require participant recruitment and consent.

## Smart Study mode

Use Smart Study to combine multiple decks and configure how you recall and review answers.

| Technique | What it does | Research origin |
|---|---|---|
| Active Recall (Typing) | You type the answer before revealing the back side. You compare local free-text answers with the reference; structured tasks and optional AI provide content feedback. | Roediger and Karpicke (2006); generation effect |
| Confidence check | You rate certainty (Not sure / Maybe / Confident) before revealing, then compare your certainty with the checked result, without a calibration score. | Dunlosky and Metcalfe; metacognition research |
| Elaborative Why-Prompt | After reviewing, you briefly type why the answer is correct. Saved to the card history. | Pressley et al.; Chi et al. (self-explanation) |
| Mix decks | Cards alternate across selected decks. Choose related topics or problem types; a single deck is already shuffled. | Rohrer and Pashler (2007) |
| Spacing (always on) | FSRS-5 schedules each card individually. | Cepeda et al.; Ebbinghaus |
| Pomodoro timer | Optional 10 or 25 minute focused session, or no limit; expiration of a 25-minute timer starts a 7-minute break. | Cirillo |

Each technique can be toggled independently in Smart Study setup. Preferences (selected decks, toggles, duration, and evaluation mode) persist in `localStorage` under `ankiweb_smart_config`. Answer feedback is separate from your rating: **Again**, **Hard**, **Good**, and **Easy** are always chosen manually. Session counts include repeated ratings of re-queued cards.

### Reviewing an answer

The result shows the compact question, a verdict with its evaluation source, your answer and the reference answer, then feedback. The answers appear side by side from 900 px and stack on smaller screens. Reference prose uses a 17 px reading layout; structured solutions and formulas retain their own presentation.

The optional **Why is this correct?** section starts collapsed unless an explanation is already saved. Rating buttons stay reachable at the bottom while scrolling. Incorrect results visually recommend Again, correct results Good, and partial results Hard; this is a suggestion, not an applied rating. You can always choose any rating yourself. The numeric shortcuts are available while a rating button has focus. Use Tab to reach a rating, then press 1–4.

**Undo last rating** is available in both learning modes until the next rating or until you leave the session, including on the completion screen. It restores the previous card and its scheduling, history and statistics. It also restores the same generated question and Smart Study feedback. Unrated input on the following card is discarded. Undo is kept only for the open session. After the time limit, undo removes the rating while keeping completion or the Pomodoro break and its original clock.

Select local or AI answer assessment in session setup. Manage keys and test the connection under **Preferences → AI management**; saving a key does not change the selected assessment mode.

### Local answer assessment

Free text (legacy cards, `short_text`, `long_text`) is self-assessed against the reference answer. The app does not infer correctness from matching wording, including exact text matches. Formula answers are compared locally where the app can do so reliably (see [task types](task-types.md)); derivative notation and other unsupported formulas, as well as working steps, require self-assessment in local mode. AI mode can provide semantic feedback; failures preserve the input without switching evaluators.

Structured choices, true/false, cloze, matching, ordering, and numeric calculations use their declared solutions. Text gaps accept stored answers and alternatives. Numeric calculations support fractions, scientific notation, tolerances and declared value–unit pairs. See [task types](task-types.md).

### Review and practice policy

At session start, both modes randomly mix available overdue, due-today, new and flagged relearning cards within each deck. Overdue cards and reviews have no fixed front-of-queue position. Cards with fewer previous reviews are more likely to appear earlier, but any eligible card can come first. The weight is `1 / (1 + cardStats.reviews)`, with missing statistics counting as zero reviews. Difficulty and error rates no longer affect this order. A new session draws a new order; an existing session keeps its queue.

In Smart Study, **Mix decks** additionally alternates between selected decks. If none of the selected decks has available due, new or flagged relearning cards, the remaining available cards are offered for voluntary practice with the same weighted shuffle. The shuffle does not change FSRS due dates or bypass practice delays.

Both modes delay another attempt after Again/Hard by ten minutes, persisted across restarts and mode changes. This is a product default, not a universal research optimum. Other available cards continue; if only delayed cards remain, the session finishes and shows the next available practice time. Again allows up to two extra attempts and Hard one per session. Unresolved regular learning steps remain flagged for later sessions.

Queue entries distinguish regular reviews, relearning steps and voluntary practice. Only regular reviews and relearning update FSRS. Voluntary practice preserves all scheduler fields and existing relearning flags; sessions are marked `practice` in JSON statistics. `cardStats.practiceAvailableAt` is an optional millisecond timestamp; old backups need no migration. Past intervals are not recalculated on upgrade.

FSRS-5 includes same-day stability updates and damped difficulty changes with the existing weights and 90% desired retention. Reference: [algorithm reference](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm). Calendar-day elapsed time and day-based due dates remain in use.

## Keyboard shortcuts

**Standard study**

| Key | Action |
|---|---|
| Space / Enter | Flip card |
| 1 | Rate Again |
| 2 | Rate Hard |
| 3 | Rate Good |
| 4 | Rate Easy |

**Smart Study (typing phase)**

| Key | Action |
|---|---|
| Enter | Submit a single-line answer; insert a newline in a multiline answer |
| Ctrl/Cmd+Enter | Submit an answer, including multiline and formula fields |
| Shift+Enter | Newline in a multiline answer field |

**Smart Study (reviewing phase)**

| Key | Action |
|---|---|
| 1 / 2 / 3 / 4 | Rate Again / Hard / Good / Easy while a rating button has focus |

In both modes, **1**-**4** only rate a card while a rating button has focus; modifier combinations do not rate cards. Standard Study's **Space** / **Enter** card-flip shortcuts apply when focus is outside buttons, inputs, textareas, selects, and editable cells. **Enter** submits the deck-name dialog; **Escape** closes an editor dialog.
