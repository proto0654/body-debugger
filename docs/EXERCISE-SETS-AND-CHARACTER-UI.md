# Exercise sets and character dashboard

Desk workers should get more varied exercise reminders and be able to understand how their choices affect the next break. The dashboard should make it easier to explore a character's appearance, history, and sample scenarios with fewer tab changes.

Approved on 1 December 2026.

## In scope

- Deliver the full library of ready-made sets for both Home and Office, including athletic and equipment-based themes. Expand the built-in exercises wherever selection would otherwise repeat the same movement. Check coverage after location, equipment, interval, and personal restrictions are applied.
- Trace how users discover a set, configure exercise selection, and see the result. Keep one exercise per reminder.
- Activating a ready-made set should make its theme more frequent across reminders. Other eligible exercises should still appear. For example, a shoulder and back set still leaves room for a leg movement.
- An exercise build has a primary set and one optional secondary emphasis. The primary theme has more influence than the secondary theme. Both use the movements eligible at the current location. For example, Strength can be primary and Hands and Forearms secondary.
- Open the dashboard on the character scene. From that screen, users can start the recommended break, see their active exercise set, and browse their history. Use the MMO character and skill build reference to explore how fitting and sample scenarios fit around that scene.
- Use the same character scene for Today, personal history, and sample scenarios. Label the timeline with the real date or sample name. Make examples available before the first real session and provide a direct return to Today. Sample playback uses isolated session data.
- Let users select Home or Office. The location must affect which exercises can be recommended. Office breaks should work in a shared workplace where workout space and equipment may be unavailable.
- Office starts with three independent conditions enabled: quiet movements, low-sweat movements, and seated or standing movements only. Users can turn off any one condition in location settings while retaining the other two. For example, allowing floor exercises in a spare room keeps the noise limit in force.
- Store equipment separately for Home and Office. Office starts with an empty list. An exercise that requires equipment is eligible only when that equipment is available at the selected location.
- Keep the existing reminder layout and interaction flow. Use a compact posture cue, such as “Сидя”, “Стоя”, or “На полу”, alongside the existing text when the exercise provides a known posture. The same cue should work for built-in and user-added exercises.

```mermaid
flowchart LR
    Home[Dashboard opens on the current character] --> Break[Start the recommended break]
    Home --> Set[View the primary set and optional accent]
    Home --> History[Browse personal history]
    Home --> Sample[Preview a named sample on this scene]
    Sample --> Home
```

## Baseline before implementation

- On a fresh profile, 29 of 34 built-in exercises are eligible. Of those 29, 16 are mobility, nine strength, three cardio, and one balance. The only balance movement is a single-leg stand. A balance preset needs more eligible movements to deliver variety. See the [exercise catalog](../shared/constants/exercises.ts) and [method tags](../shared/constants/exercise-v2-tags.ts).
- The built-in batch and the empty personal batch organize catalog entries. The new themed sets change selection frequency. The [picker](../shared/domain/picker.ts) already weights zones and methods.
- Exercises already record posture, noise, and whether they are suitable for a break without working up a sweat. The [reminder adapter](../shared/domain/exercise-picker.ts) does not currently pass location preferences to the picker. The [popup](../src/views/PopupView.vue) already has the written instruction and side-change cues.
- The [legacy exercise conversion](../shared/domain/exercise-v2.ts) fills in standing posture when context is missing. Account for this when deciding whether a record contains enough information to display a posture cue.
- A reminder can fall back to an excluded movement when a queue slot has no eligible matches. The library also shows an empty result for its built-in batch filter, and its chance estimate omits the queue and daily exclusions. A blank first queue slot can leave later assignments waiting. These affect whether people can trust the set preview. See the [picker adapter](../shared/domain/exercise-picker.ts), [queue](../shared/domain/queue.ts), and [library](../src/components/catalog/CatalogLibrary.vue).
- The [dashboard](../src/views/DashboardView.vue) splits fitting, development, and real history across three character tabs. Six [sample stories](../shared/domain/laboratory.ts) sit behind the developer settings. The catalog counts and fallback were checked against domain code at revision `6ef668a`. The UI paths were traced in source.

## Coverage for the full library

| What the user wants | Themes to cover |
|---|---|
| A break from desk work | Neck and shoulders, shoulder blades and upper back, hands and forearms, hips and legs after sitting |
| A movement goal | Mobility and stretching, strength, cardio, balance and coordination, striking practice |
| A particular body area | Upper body, core, lower body, whole body |
| To use available equipment | Resistance band, dumbbells, heavy bag for loaded movements, punching bag for striking |

These are coverage dimensions. A single set can serve several goals. For example, a shoulder and upper back set can include quiet desk movements and resistance-band exercises when a band is available. The [catalog axes](../shared/constants/catalog-axes.ts) and [equipment catalog](../shared/constants/equipment.ts) define the current baseline.

For each published set, list its suitable locations, count distinct eligible movements on representative profiles, and sample repeated reminders to see which exercises actually appear. Record and address any theme that repeatedly offers just one movement. When no themed movement is eligible, explain the reason in the set picker and respect the user's restrictions.

### Measured coverage

The built-in library contains 56 movements. Counts below use a 45-minute interval and no personal exclusions. Default Office has an empty equipment list and all three office conditions enabled. The equipped Home profile has all four supported items.

| Set | Default Office | Home, no equipment | Home, equipped |
|---|---:|---:|---:|
| Шея и плечи | 5 | 5 | 5 |
| Лопатки и верх спины | 5 | 5 | 7 |
| Кисти и предплечья | 5 | 5 | 5 |
| Таз и ноги после сидения | 7 | 7 | 7 |
| Подвижность и растяжка | 23 | 23 | 23 |
| Сила | 6 | 10 | 19 |
| Кардио | 6 | 7 | 7 |
| Баланс и координация | 4 | 4 | 4 |
| Ударка | 0 | 0 | 3 |
| Верх тела | 15 | 15 | 23 |
| Корпус | 7 | 10 | 11 |
| Низ тела | 14 | 15 | 16 |
| Всё тело | 3 | 4 | 6 |
| С резинкой | 0 | 0 | 3 |
| С гантелями | 0 | 0 | 3 |
| С силовым мешком | 0 | 0 | 3 |
| **Eligible across the full library** | **39** | **44** | **56** |

The [coverage test](../tests/unit/exercise-sets.test.ts) checks at least three eligible movements and at least three selected movements for each set in its supported baseline profiles. Each simulation runs 280 picks while accumulating prior sessions.

## Design decisions

- On upgrade, carry the existing equipment list and its enabled setting into Home. Leave Office empty. This preserves existing choices and avoids assuming which items people take to work.
- For read-only playback, reuse the [chronicle](../shared/domain/chronicle.ts) to reconstruct development from sessions. Its [character context](../shared/domain/character-context.ts) supplies appearance and build separately.
- Open appearance fitting beside the character on the main scene. Preview an appearance or body type there and keep the existing Apply action for saving it.
- Use the same eligibility rules for reminder picks, queue entries, dashboard recommendations, and the library's chance estimate. Recheck eligibility when the location changes. If a set has no matches, use other eligible movements. If no eligible movement exists, surface that state without starting an exercise.

## Implementation order and acceptance checks

| Stage | What will work | How to verify it |
|---|---|---|
| 1. Consistent selection | Use one eligibility decision across the reminder, preview, manual start, library, and queue. Fix the built-in batch filter, blank queue slot, and fallback that can bypass restrictions. | With a neck restriction and an unavailable striking slot, offer another eligible movement. With zero eligible movements, start no session. A later assigned slot progresses after the preceding break. The built-in library filter finds the shipped entries. |
| 2. Home and Office | Persist the active location, separate inventories, and independent Office conditions. Re-evaluate the recommendation and pending queue choices after a location change. | Upgrade a profile with dumbbells and restart. Home retains the old inventory and enabled setting. Office starts empty. An old Home recommendation cannot start an ineligible exercise in Office. Allowing floor exercises changes only the posture condition. |
| 3. Exercise build | Add a primary set and optional accent to selection. Give users a short explanation of what each set favors and whether it is available here. Keep existing catalog batches usable. | On the same profile and simulated session histories, compare neutral selection, primary alone, and primary plus accent. The primary increases its theme's frequency. Adding the accent increases its own theme while the primary retains greater influence. Other eligible themes still appear. |
| 4. Full catalog | Inventory the movements that already cover each theme, then author and validate the missing ones. Include all methods, body areas, desk needs, and supported equipment listed above. Check instructions, dose, posture, restrictions, and equipment for each new entry. | Produce a per-set coverage report for default Office, Home without equipment, and Home with the relevant items. Each set must offer at least three distinct movements on each baseline profile it claims to serve. Repeated selections must show actual variety. Show an availability reason where the set does not apply. |
| 5. Character scene | Open on the character with the recommended break, active location, and both build slots in reach. Use contextual controls for fitting, personal history, and named example stories. Keep the exercise library and settings reachable. | From the opening screen, start the shown break, change a build, preview and cancel an appearance, scrub a real session, and return to Today. On a new profile, play and exit an example before the first break. Confirm that sessions, streak, and appearance match the real profile on return. |
| 6. Popup cue and release verification | Add the known posture beside duration in the existing popup. Exercise the complete tray-to-reminder flow with the new catalog and scene. | Check a built-in exercise, an approved AI exercise with explicit posture, and a legacy exercise with unknown posture. Verify duration and side-change cues, complete a break, and see one real session on the timeline. Run typecheck, Vitest, and an Electron smoke test with fresh and upgraded profiles. |

Stages 1 and 2 establish the eligibility rules used to judge set coverage. Catalog authoring can begin once those rules and the build model are defined. The character scene can then use the same recommendation and build state. Verify the integrated flow against the completed library.

## Deferred

- Per-exercise illustrations and animations. They require artwork for every movement, including exercises users add through an AI API.
