import type { ProfileShift } from '../types/exercise-v2'
import type { AppSettings, ExerciseBuildSettings, OfficeExerciseSettings } from '../types/settings'
import { normalizeExerciseBuild } from '../constants/exercise-sets'
import { normalizeExerciseLocation } from './exercise-location'
import { migrateFocusV1, normalizeFocusV2 } from './focus-v2'

export type SelectionProfile = Pick<AppSettings, 'pickerMode' | 'profileStrength' | 'focusV2' | 'inventory' | 'limitations'> & {
  office: OfficeExerciseSettings
  exerciseBuild: ExerciseBuildSettings
  userShifts: ProfileShift[]
}

export interface SelectionProfileChange {
  before: Partial<SelectionProfile>
  after: Partial<SelectionProfile>
}

export function selectionProfile(settings: AppSettings): SelectionProfile {
  const focusV2 = normalizeFocusV2(settings.focusV2, settings.focus)
  const hasPriorities = [...Object.values(focusV2.zones), ...Object.values(focusV2.methods)].some(level => level !== 0)
  return {
    pickerMode: settings.pickerMode,
    profileStrength: settings.profileStrength,
    focusV2: hasPriorities ? focusV2 : migrateFocusV1(settings.focus),
    exerciseBuild: normalizeExerciseBuild(settings.exerciseBuild),
    inventory: { enabled: settings.inventory.enabled, items: [...settings.inventory.items] },
    office: normalizeExerciseLocation(settings.location).office,
    limitations: [...settings.limitations],
    userShifts: settings.profileShifts.filter(shift => shift.source === 'user').map(shift => ({ ...shift }))
  }
}

type ProfileKey = keyof SelectionProfile
const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export function selectionProfileChange(before: SelectionProfile, after: SelectionProfile): SelectionProfileChange {
  const change: SelectionProfileChange = { before: {}, after: {} }
  for (const key of Object.keys(before) as ProfileKey[]) {
    if (equal(before[key], after[key])) continue
    Object.assign(change.before, { [key]: before[key] })
    Object.assign(change.after, { [key]: after[key] })
  }
  return change
}

export function applySelectionProfile(settings: AppSettings, changes: Partial<SelectionProfile>): AppSettings {
  const { office, userShifts, ...fields } = changes
  const location = normalizeExerciseLocation(settings.location)
  return {
    ...settings,
    ...fields,
    // Saving an explicit V2 profile also clears the legacy picker fallback.
    focus: fields.focusV2 ? { primary: null, accents: [] } : settings.focus,
    location: office ? { ...location, office } : location,
    profileShifts: userShifts
      ? [...settings.profileShifts.filter(shift => shift.source !== 'user'), ...userShifts.map(shift => ({ ...shift, source: 'user' as const }))]
      : settings.profileShifts
  }
}

/** Use the latest main-owned profile as the base and reject changes to fields edited elsewhere. */
export function mergeSelectionProfile(settings: AppSettings, change: SelectionProfileChange): AppSettings | null {
  const current = selectionProfile(settings)
  const changes: Partial<SelectionProfile> = {}
  for (const key of Object.keys(current) as ProfileKey[]) {
    if (!Object.prototype.hasOwnProperty.call(change.after, key)) continue
    if (equal(current[key], change.after[key])) continue
    if (!equal(current[key], change.before[key])) return null
    Object.assign(changes, { [key]: change.after[key] })
  }
  return applySelectionProfile(settings, changes)
}
