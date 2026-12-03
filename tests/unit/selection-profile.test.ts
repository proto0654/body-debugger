// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { applySelectionProfile, mergeSelectionProfile, selectionProfile, selectionProfileChange } from '@shared/domain/selection-profile'
import { effectiveFocus, emptyFocusV2 } from '@shared/domain/focus-v2'
import { makeSettings } from '../fixtures'

describe('selection profile draft', () => {
  it('applies the changed profile while retaining a pause and active place changed elsewhere', () => {
    const original = makeSettings()
    const base = selectionProfile(original)
    const draft = structuredClone(base)
    draft.focusV2.methods.mobility = 2
    draft.office.noFloor = false
    const latest = makeSettings({ paused: true, location: { active: 'office', office: base.office } })
    const result = mergeSelectionProfile(latest, selectionProfileChange(base, draft))!
    expect(result.paused).toBe(true)
    expect(result.location?.active).toBe('office')
    expect(result.location?.office.noFloor).toBe(false)
    expect(result.focusV2.methods.mobility).toBe(2)
  })

  it('rejects a conflicting change and preserves AI shifts', () => {
    const baseSettings = makeSettings()
    const base = selectionProfile(baseSettings)
    const draft = structuredClone(base)
    draft.pickerMode = 'focus'
    const latest = makeSettings({ pickerMode: 'push' })
    expect(mergeSelectionProfile(latest, selectionProfileChange(base, draft))).toBeNull()
    const llmShift = { axis: 'zone', key: 'core', level: 1, source: 'llm', changesetId: 'one', until: '2099-01-01T00:00:00.000Z' } as const
    const merged = applySelectionProfile(makeSettings({ profileShifts: [llmShift] }), { userShifts: [] })
    expect(merged.profileShifts).toEqual([llmShift])
  })

  it('honours neutral priorities after legacy migration and expires temporary accents at the given time', () => {
    const settings = makeSettings({ focus: { primary: 'strength', accents: [] } })
    const neutral = emptyFocusV2()
    const result = applySelectionProfile(settings, { focusV2: neutral })
    expect(result.focus.primary).toBeNull()
    const shift = { axis: 'method', key: 'strength', level: 2, source: 'user', until: '2026-10-30T12:00:00.000Z' } as const
    expect(effectiveFocus(neutral, [shift], Date.parse('2026-10-30T11:59:59Z')).methods.strength).toBe(2)
    expect(effectiveFocus(neutral, [shift], Date.parse('2026-10-30T12:00:00Z')).methods.strength).toBe(0)
  })
})
