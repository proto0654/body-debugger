# Catalog UI — library, explainer, playground, preferences

Status: **implemented** (phases 4a–8b). Companion to [CATALOG-V2.md](CATALOG-V2.md). Every function and field referenced here is defined there unless listed in §9. This file describes the dashboard side only.

Goal: choose an exercise, understand the movement, start a break, and review its effect without opening diagnostic tools. Demonstrations use existing text instructions; illustrations and video are future work.

## 0. Principles

1. Put the action and instruction before algorithm details.
2. Use shared picker hard filters and dose rules in both manual and automatic paths.
3. Keep previews read-only: no session writes, queue consumption or earned-character changes.
4. Reveal probabilities, coefficients and raw payloads only on request.
5. Preserve keyboard navigation, visible focus and list context on return.
6. Optional AI and diaries must not block the core cycle.

## 1. Navigation

Primary sections are «Сегодня», «Упражнения», «Персонаж» and «Прогресс». Today puts the next exercise, location, reminder state and queue first. Character owns fitting, development and chronicle. Settings are a separate utility entry. Navigation uses `#/dashboard?tab=...&section=...`, with optional `exercise` and AI `task` parameters; browser Back restores the selected location. Legacy calendar/stats and laboratory/playground links remain supported.

| Exercise subsection | Purpose |
|---|---|
| **Каталог** | Search, basic zone/availability filters, text instruction and explicit exercise start |
| **Подбор** | Strategy, exercise themes, priorities, temporary accents, equipment by location, Office conditions and physical limitations |
| **Коллекции** | Existing set management, dose-hint mode, approval and revert |
| **Следующие перерывы** | Keyboard-accessible queue editing |
| **ИИ-помощник** | Task → request preview → proposals → reviewed application |

JSON import and manual editing are catalog actions. Settings → developer tools retains the native laboratory, picker sandbox and coverage matrix. Their data/profile isolation remains unchanged.

Selection settings are edited in a draft. The preview compares eligible exercises and relative probabilities, explains the first queue slot, and keeps edits across navigation. Apply sends changed fields to main, where conflicting changes are rejected and other current settings are preserved. Cancelling restores the saved profile. Switching the active location on Today remains immediate.

## 2. Library and exercise preview

At 960px window width the list and selected exercise appear side by side. Below 880px the selected exercise replaces the list; returning retains search, filters and list scroll. The library includes archived, disabled and shadowed entries for inspection, while the default view contains only active available entries. Hard filters are enforced again in main before launch.

Rows show title, calculated duration, direction and equipment. The preview contains the existing instruction, duration, posture, conditions, start and pin actions. History, selection explanations and technical parameters are disclosure sections. Archived/unavailable entries explain why launch is disabled.

## 3. Main-owned preview and launch

`previewNextExercise` computes the normal picker result without side effects and returns an ephemeral token, or null when there is no eligible recommendation. The recommendation stays stable until the catalog, settings, history, queue or local day changes. The next automatic or tray break uses the same recommendation while those inputs still match.

`startExercise` distinguishes recommendation and catalog sources. A recommendation must match its current token; stale requests require review and another click. A successful automatic or recommendation popup advances the queue. An empty first slot allows a normal pick and still advances later assignments. An explicit catalog start leaves the queue untouched, resolves the exercise in main, applies daily exclusions and uses the current dose. Existing popups are focused; playback/grace blocks new launches; manual starts remain available while paused.

V2 metadata (timer, intensity, zones, conditions and physical limitations) survives the legacy popup adapter. A failed queue write or popup creation does not consume the queued exercise. The existing tray/openPopup path remains available.

## 4. AI assistant

Connection configuration belongs to settings. The assistant supports generating selected zone/method variants or thin coverage cells, editing a user set, and analysing progress. Retagging is an additional tool. Only progress analysis requires the existing aggregate-sharing opt-in; weight, photos and physical limitations are not added to requests.

Before sending, users inspect the task, target set and actual payload. If it changes before dispatch, the assistant refreshes the preview and requires another confirmation. Pinia retains pending requests, instructions and drafts across navigation; stored drafts can be reopened after restart.

Main computes proposal titles, actions and field comparisons from the actual apply input. A review token covers operations, catalog, profile shifts, overrides and model; applying stale comparisons requires re-review. Rejected operations cannot be selected; an empty selection cannot be applied. Historical entries without saved before-values show the stored operations without fabricated comparisons. Existing discard/revert semantics remain in place.

## 5. Character fitting and progress

Appearance drafts live in Pinia and do not write until Apply. Pack and build use the existing independent persistence operations; partial failure retains the remaining draft and shows saved values. Cancel restores the saved appearance. Earned form/branch and temporary condition are distinct from cosmetic choices. Voice preview lives with the character; global audio remains in settings. The scene shows the selected appearance during fitting. Real history and the six named sample stories render in the same scene. Real history can use native preview playback. Sample playback moves only the local timeline cursor, independently of personal progress. Manual state controls live in the laboratory.

Character state stays bound to its own Pinia instance while the laboratory profile is active. Saving appearance recomputes earned stage and branch from the main process's current session history, so an older renderer snapshot cannot overwrite completed progress. The journey shows the cumulative completed count and the next stage threshold alongside progress within the current stage.

Progress keeps the calendar/statistics and enabled diaries. Disabled weight/photo diaries have compact opt-in actions. The contextual AI entry opens the same assistant with the tune task.

### Exercise build and location

Today shows the active location. Selection contains the exercise themes. The primary theme and optional accent change the relative weight of eligible movements. Theme controls show their current availability and explain when a theme has no matches. Home uses the existing inventory field. Office has a separate inventory and defaults to quiet, low-sweat movements performed seated or standing. Each condition can be switched independently.

The popup shows posture beside duration when the exercise declares it. Legacy entries with inferred posture omit that label.

## 6. Pure helpers (`shared/domain/catalog-sandbox.ts`, `queue.ts`)

| Function | Returns |
|---|---|
| `poolSnapshot(input)` | candidates + eligible count, effective size, top mass |
| `effectiveSize(probs)` | `1 / Σ p²` |
| `comboMatrix(input)` | 20 cells: top-3, mass, effective size |
| `simulate(input, n, seed)` | zone/method shares, uniqueness, streaks, histogram |
| `simulateWeek(input, days, perDay, seed)` | day strips + heatmap |
| `previewDelta(before, after)` | gained / lost / moved rows |
| `applyQueue(input, queue)` | restricted pool + skip notes |

## 7. Edge states

Pool too small (effective size &lt; 8) → warning + generate / import. Sandbox unsaved changes kept until reload (no leave prompt). Archived pin → недоступно. Empty history → neutral chance/history. Large catalogs → virtualise when needed.

## 8. Phases (extends CATALOG-V2 §12)

| # | Phase | Acceptance |
|---|---|---|
| 4a | `field-docs`, «Как это работает», read-only «Каталог» | instruction/action first; technical explanation uses `explainPick` |
| 4b | Playground + Пул + `poolSnapshot` / baseline A | level change re-ranks; Apply writes after diff |
| 4c | Combo matrix | dead cells marked; click loads combination |
| 7a | Simulation + Week | same seed → identical; λ moves shares toward targets |
| 7b | Preference board + user `profile_shift` | Today expires at midnight; delta matches picker |
| 8a | Next-breaks queue | pin shown once at next trigger; invalid pins skipped |
| 8b | Manual `edit` changeset + consequence panel | undo works; shipped forks |

## 9. Deltas against CATALOG-V2

1. `ProfileShift.changesetId` optional; add `source: 'llm' | 'user'`. Preference board writes user shifts without a changeset.
2. Pick path and explain path share `applyQueue` (or equivalent constraint) so they stay identical.
3. Durable `queue.json` under `.userdata/data/` (envelope `{ version, data }`, atomic writes).
4. `FieldDoc` registry + `catalog-tuning.ts` are the sources for explanatory text and constants.

## 10. Locked decisions

1. Pin = once (repeat toggle later).
2. Sandbox shares scaffolding ideas with Laboratory; separate controls / Pinia `sandbox` store until both settle.
3. Preference-board «Что изменится» computes **on drop**, not during drag.

## Related

- Domain SoT: [CATALOG-V2.md](CATALOG-V2.md)
- Components: `src/components/catalog/`
- Constants: `shared/constants/field-docs.ts`, `catalog-tuning.ts`
