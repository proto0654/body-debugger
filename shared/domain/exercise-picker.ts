import { EXERCISE_CATALOG, FALLBACK_EXERCISE } from '../constants/exercises'
import type { Exercise } from '../types/exercise'
import type { Session } from '../types/session'
import type { AppSettings } from '../types/settings'
import { resolveCatalog } from './catalog'
import { upgradeExercise, toExerciseV1 } from './exercise-v2'
import { compactPickTrace, explainPick, type PickInput, type PickTrace } from './picker'
import { nowDate } from './clock'
import { migrateFocusV1 } from './focus-v2'
import { applyQueue, emptyQueue, type BreakQueue, type QueueSkipNote } from './queue'

/**
 * Thin adapter over picker v2 (CATALOG-V2 §4).
 * Legacy callers keep using `pickNextExercise` with v1 Exercise[].
 */

export interface PickerContext {
  catalog?: Exercise[]
  recentSessions: Session[]
  settings: AppSettings
  now?: Date
  /** Injectable RNG so callers (and tests) can make the pick deterministic */
  random?: () => number
  /** Optional next-breaks queue (CATALOG-UI §5). */
  queue?: BreakQueue
}

export interface PickedExercise {
  exercise: Exercise
  pickTrace: PickTrace
  queueNotes?: QueueSkipNote[]
  consumeQueueSlot?: boolean
}

function seedFromRandom(random: () => number): number {
  return Math.floor(random() * 0xffffffff) >>> 0
}

function hasAnyFocus(focus: { zones: Record<string, number>; methods: Record<string, number> }): boolean {
  return (
    Object.values(focus.zones).some((level) => level !== 0) ||
    Object.values(focus.methods).some((level) => level !== 0)
  )
}

export function cyclePickInput(
  catalog: PickInput['catalog'],
  settings: AppSettings,
  recentSessions: readonly Session[],
  now = nowDate()
): PickInput {
  return {
    catalog,
    recentSessions,
    settings,
    focus: settings.focusV2 && hasAnyFocus(settings.focusV2)
      ? settings.focusV2
      : migrateFocusV1(settings.focus),
    profileStrength: settings.profileStrength,
    overrides: settings.overrides,
    useShareProfile: true,
    now
  }
}

export function pickNextExerciseDetailed(context: PickerContext): PickedExercise | null {
  const { settings } = context
  const seed = seedFromRandom(context.random ?? Math.random)
  const catalog = context.catalog ?? EXERCISE_CATALOG
  const resolved = resolveCatalog(catalog.map(upgradeExercise), [], settings.overrides)
  const baseInput = cyclePickInput(resolved, settings, context.recentSessions, context.now)
  const queued = applyQueue(baseInput, context.queue ?? emptyQueue())
  const explanation = explainPick(queued.input, seed)
  const picked = queued.input.catalog.find(exercise => exercise.id === explanation.chosenId)
  if (!picked) return null

  return {
    exercise: toExerciseV1(picked, catalog.find(exercise => exercise.id === picked.id)?.category),
    pickTrace: compactPickTrace(explanation),
    queueNotes: queued.notes,
    consumeQueueSlot: queued.consumeSlot
  }
}

/** Synthetic and legacy renderer flows require a fixture even when their pool is empty. */
export function pickNextExercise(context: PickerContext): Exercise {
  return pickNextExerciseDetailed(context)?.exercise ?? FALLBACK_EXERCISE
}
