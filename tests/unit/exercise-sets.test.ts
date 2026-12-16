import { describe, expect, it } from 'vitest'
import { defaultSettings, normalizeSettings } from '../../electron/main/persistence/defaults'
import { EXERCISE_SETS, matchesExerciseSet } from '@shared/constants/exercise-sets'
import { resolveCatalog, shippedCatalogV2 } from '@shared/domain/catalog'
import { cyclePickInput, pickNextExerciseDetailed } from '@shared/domain/exercise-picker'
import { exerciseUnavailableReason } from '@shared/domain/exercise-start'
import { explainPick } from '@shared/domain/picker'
import { emptyQueue } from '@shared/domain/queue'
import { toExerciseV1, upgradeExercise } from '@shared/domain/exercise-v2'
import type { Session } from '@shared/types/session'
import { makeExercise, makeSession, seededRandom } from '../fixtures'

const catalog = resolveCatalog(shippedCatalogV2(), [])
const office = normalizeSettings({ location: { active: 'office', office: defaultSettings().location!.office } })
const equipped = normalizeSettings({
  inventory: { enabled: true, items: ['resistance-band', 'dumbbells', 'bag-50', 'punching-bag'] }
})
const home = defaultSettings()

describe('exercise locations and sets', () => {
  it.each(EXERCISE_SETS)('has at least three eligible movements for $title in its baseline locations', set => {
    const homeOnly = ['striking', 'band', 'dumbbells', 'loaded-bag'].includes(set.id)
    const profiles = homeOnly ? [equipped] : [home, office]
    for (const profile of profiles) {
      const input = cyclePickInput(catalog, { ...profile, exerciseBuild: { primary: set.id, accent: null } }, [])
      const matching = catalog.filter(exercise => matchesExerciseSet(set, exercise)
        && !exerciseUnavailableReason(exercise, profile))
      expect(matching.length).toBeGreaterThanOrEqual(3)
      const random = seededRandom(42)
      const offered = new Set<string>()
      const recentSessions: Session[] = []
      const start = Date.UTC(2026, 9, 26, 8)
      for (let index = 0; index < 280; index++) {
        const now = new Date(start + index * 45 * 60_000)
        const seed = Math.floor(random() * 0xffffffff)
        const exerciseId = explainPick({ ...input, recentSessions, now }, seed).chosenId
        offered.add(exerciseId)
        recentSessions.push(makeSession({ exerciseId, triggeredAt: now.toISOString() }))
      }
      expect(matching.filter(exercise => offered.has(exercise.id)).length).toBeGreaterThanOrEqual(3)
    }
  })

  it('ships gentle seated and standing movements with usable safety metadata', () => {
    const movements = catalog.filter(exercise => exercise.method === 'loosen_up')
    expect(movements).toHaveLength(7)
    expect(new Set(movements.map(exercise => exercise.dominantZone))).toEqual(new Set(['upper', 'core', 'lower', 'full']))
    expect(movements.every(exercise => exercise.context.quiet && exercise.context.noSweat && !exercise.equipment?.length && exercise.avoidIf?.length)).toBe(true)
    expect(movements.some(exercise => exercise.timer.perSide)).toBe(true)
  })

  it('keeps older equipment at home and applies each office condition independently', () => {
    const settings = normalizeSettings({ inventory: { enabled: true, items: ['dumbbells'] } })
    const row = catalog.find(exercise => exercise.id === 'dumbbell-rows')!
    const plank = catalog.find(exercise => exercise.id === 'plank')!
    const jumps = catalog.find(exercise => exercise.id === 'jumping-jacks')!
    expect(settings.location?.office.inventory.items).toEqual([])
    expect(exerciseUnavailableReason(row, settings)).toBeNull()
    settings.location!.active = 'office'
    expect(exerciseUnavailableReason(row, settings)).toMatch(/инвентарь/)
    expect(exerciseUnavailableReason(plank, settings)).toBeTruthy()
    settings.location!.office.noFloor = false
    expect(exerciseUnavailableReason(plank, settings)).toBeNull()
    expect(exerciseUnavailableReason(jumps, settings)).toBeTruthy()
    expect(settings.inventory.items).toEqual(['dumbbells'])
  })

  it('favors both themes, keeps other options, and reduces immediate repeats', () => {
    const input = cyclePickInput(catalog, {
      ...home, exerciseBuild: { primary: 'strength', accent: 'hands' }
    }, [])
    const neutral = explainPick({ ...input, settings: home }, 1)
    const built = explainPick(input, 1)
    const strength = EXERCISE_SETS.find(set => set.id === 'strength')!
    const hands = EXERCISE_SETS.find(set => set.id === 'hands')!
    for (const exercise of catalog) {
      const original = neutral.candidates.find(item => item.id === exercise.id)!
      const next = built.candidates.find(item => item.id === exercise.id)!
      const multiplier = matchesExerciseSet(strength, exercise) ? 2 : matchesExerciseSet(hands, exercise) ? 1.4 : 1
      expect(next.weight).toBeCloseTo(original.weight * multiplier)
    }
    const withSkip = explainPick({ ...input, recentSessions: [makeSession({ exerciseId: 'wrist-circles', status: 'skipped' })] }, 1)
    expect(withSkip.candidates.find(item => item.id === 'wrist-circles')!.weight)
      .toBeLessThan(built.candidates.find(item => item.id === 'wrist-circles')!.weight)
  })

  it('checks eligibility before narrowing to an unavailable constraint and leaves an empty pool empty', () => {
    const queue = emptyQueue()
    queue.slots[0] = { kind: 'constraint', axis: 'method', key: 'striking' }
    const settings = normalizeSettings({ limitations: ['neck'] })
    const context = { queue, settings, recentSessions: [], random: () => 0 }
    const picked = pickNextExerciseDetailed(context)
    expect(picked?.consumeQueueSlot).toBe(true)
    expect(picked?.exercise.avoidIf ?? []).not.toContain('neck')
    expect(pickNextExerciseDetailed({ ...context, catalog: [] })).toBeNull()
  })

  it('omits inferred posture from the popup and preserves explicit posture', () => {
    const legacy = makeExercise({ id: 'legacy' })
    expect(toExerciseV1(upgradeExercise(legacy)).context).toBeUndefined()
    const explicit = { ...legacy, context: { posture: 'seated' as const, quiet: true, noSweat: true } }
    expect(toExerciseV1(upgradeExercise(explicit)).context).toEqual(explicit.context)
  })
})
