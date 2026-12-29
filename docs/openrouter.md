# OpenRouter configuration

[Documentation index](README.md) · [Study guide](study-guide.md) · [Development and releases](development.md)

OpenRouter evaluation is optional in macOS/Windows Electron and native iOS/Android. The browser uses local evaluation. AI feedback judges the submitted content; the learner still chooses the review rating. A suggested button in Smart Study does not apply a rating.

Answer and working feedback is requested in one to three complete sentences and displayed without truncating it at 240 characters. The existing output token budget still applies. Learning-path criterion reasons retain their separate format and length limits. Feedback already truncated by an older app version cannot be reconstructed locally; a new evaluation is needed to obtain a new explanation.

## Set up a key

1. Create a personal inference key on the [OpenRouter keys page](https://openrouter.ai/settings/keys). Management keys cannot evaluate answers.
2. Open **Smart Study → Answer evaluation** in an installed app or Electron development session.
3. Enter the key and choose **Validate and save**. Then select **OpenRouter AI** and enable typed recall.
4. Submit a non-empty answer. A failed request preserves the answer for retry; it does not silently switch to local grading.

**Test connection** validates the active key with `GET /api/v1/key`. It sends no learning content and creates no evaluation usage entry. It does not establish that the configured model is available or that enough credits remain for inference.

## Credentials and model precedence

| Context | Credentials | Model |
| --- | --- | --- |
| Electron development | Explicit in-app user key wins. Otherwise process `OPENROUTER_API_KEY`, then project `.env`, can initialize the managed credential. | Process `OPENROUTER_MODEL`, then project `.env`, then `openrouter/free`. |
| Packaged Electron | In-app user key, otherwise an explicitly opted-in build key. Runtime environment keys and `.env` are ignored. | Bundled build model, otherwise `openrouter/free`. |
| iOS / Android | In-app user key, otherwise an explicitly opted-in build key. | Native build configuration, otherwise `openrouter/free`. |
| Browser | No native AI bridge. | Local evaluation. |

Removing the key records an explicit disabled state. It survives restarts and updates, even if a managed key is available. **Use build key again** explicitly restores the current managed source. Updates refresh build-managed credentials without replacing an in-app user key.

For development, copy `.env.example` to `.env` only if no `.env` exists, then set:

```dotenv
OPENROUTER_API_KEY=YOUR_PERSONAL_INFERENCE_KEY
OPENROUTER_MODEL=provider/model-id
```

Fully quit and restart Electron after changes. Never prefix credentials with `VITE_`, because those variables can enter the renderer bundle. `.env` is plaintext and ignored by Git; do not include it in reports, exports or screenshots.

There is no model picker. Configure a model ID at development/build time. The evaluator requests strict JSON-schema output and `provider.require_parameters: true`; it does not send a fixed `temperature`. Consult the [model catalog](https://openrouter.ai/models) for supported features. `openrouter/free` can return different actual model IDs; usage history shows the model reported by the provider.

## Private builds

API keys are excluded from builds by default. The preferred installed-app setup is a personal key entered through the app.

For strictly local private builds, `SMARTL3ARN_EMBED_OPENROUTER_KEY=1` in the **build process environment** enables embedding from environment variables or the project `.env`. The flag itself is not read from `.env`. Electron, the iOS build phase and Android's preparation task use this opt-in. Building without it removes stale key resources.

Embedded keys are extractable. Do not distribute key-bearing builds. The [artifact check](development.md#building-distributables) rejects embedded credentials even in marked private builds.

Keys included in previously distributed builds must be treated as compromised. The key owner must revoke/rotate them, set an account spending limit and replace affected builds. Local artifact deletion does not revoke a key or remove copies elsewhere.

## Storage and request limits

Credentials use Electron safeStorage, iOS Keychain or Android Keystore/AES-GCM. Linux `basic_text` and `unknown` backends are rejected as secure storage; restore a working OS keyring if storage is unavailable. Keys are not included in deck backups or API logs.

Evaluation requests have local limits of **10 per minute** and **100 per local calendar day**. Submitted failures count; connection tests do not. These limits persist locally and are not an account-wide or monetary spending cap. Set a separate limit in the OpenRouter account.

## What is sent

A card evaluation sends the current deck name, question, reference answer, submitted answer, evaluation scope and requested feedback language. Calculation checks can also include the learner's working and stored reference working. Learning-path checks send the current path/activity context and rubric criteria; rubric probes are separate billable evaluations.

Other cards, session history, confidence selections and learner why-prompt elaborations are not included in a card evaluation. OpenRouter receives the API key for authentication and routes content to the selected provider. This documentation does not promise provider retention or training policies.

Matching numeric results can be checked locally; mismatching calculations may be sent to AI to assess equivalent notation and working. Other structured task types remain locally checked. See [task types](task-types.md#mathematik).

Native/desktop evaluations use a 60-second timeout and at most 4,096 output tokens. Deck name, question, reference answer, submitted answer and each combined working field are limited to 4,000 UTF-16 characters. Empty answers and **I don't know** do not call the provider.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| AI configuration unavailable | Use Electron or a native app; the browser has no AI bridge. |
| Checks remain local | Enable typed recall and AI mode. Structured tasks can intentionally remain local. |
| Key rejected / 401 | Use an active inference key rather than a management key or placeholder. |
| Credits exhausted / 402 | Check account balance and key spending limit. |
| Forbidden / 403 | Check key, model and provider restrictions. This is not necessarily an invalid key. |
| No compatible provider / 404 | Check model availability and strict structured-output support. |
| Rate limit | Wait for local limits to reset and check provider/account quotas. |
| Old key or model still used | Inspect the key source. An in-app key overrides the managed source; model changes require restart or rebuilding the package. |
| Secure storage unavailable | Restore the OS keyring/secure storage. A packaged app does not use a runtime `.env` fallback. |
| Timeout / malformed output | Export diagnostics; retry or explicitly select local mode. |
| Input too long | Shorten the affected field, including combined working and LaTeX delimiters. |

## Usage and diagnostics

**API Usage** shows requests recorded by this installation: model, date, successes/failures, tokens and provider-reported USD costs. Local checks and key validation are excluded. Reported usage is retained even if the answer body is malformed.

Unknown cost is shown as `—`, not as free. A reported zero is zero. Cached/reasoning tokens are subsets rather than extra tokens. The projection for 10,000 evaluations uses the selected requests with reported cost; it is an estimate, not a quote, account balance or spending cap. Account history and activity on other devices are not imported.

Use **API Usage → Export connection logs** after reproducing an error. Electron stores `api-usage.jsonl` and rotating `openrouter-debug.jsonl` files in its user-data directory; iOS uses Application Support/smartL3arn-AI, and Android uses the app's no-backup directory. These journals are separate from deck exports.

Logs contain whitelisted metadata such as operation, model, status, duration and normalized error codes. They exclude keys, authorization headers, card content, answers, feedback and raw provider payloads. Desktop request IDs link request phases; native logs record completions. A successful HTTP status alone does not establish a valid evaluation.

| Diagnostic | Meaning |
| --- | --- |
| Timeout during `connect` | Deadline reached before headers arrived. |
| Timeout during `read-body` | Headers arrived but the response body did not complete. |
| `ENOTFOUND` / `EAI_AGAIN` | DNS failure. |
| `ECONNRESET` / `UND_ERR_SOCKET` | Connection interrupted. |
| `invalid-response` | Provider response did not match the evaluation contract. |

For native journal regression checks on macOS, compile `ios/App/App/NativeAiJournal.swift` with `scripts/check-ios-ai-journal.swift` and run the resulting test executable. This does not replace a complete iOS build or real-device verification.
