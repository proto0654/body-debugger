import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import SelectionProfilePanel from '@/components/catalog/SelectionProfilePanel.vue'
import { useSettingsStore } from '@/stores/settings'
import { mergeSelectionProfile, type SelectionProfileChange } from '@shared/domain/selection-profile'
import { makeSettings } from '../fixtures'

describe('selection profile editor', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('previews priority changes locally and applies them without overwriting a tray pause', async () => {
    let mainSettings = makeSettings()
    const save = vi.fn(async (change: SelectionProfileChange) => {
      const merged = mergeSelectionProfile(mainSettings, change)
      if (!merged) return null
      mainSettings = merged
      return { settings: merged, progress: {}, sessions: [], weights: [] }
    })
    Object.defineProperty(window, 'api', { configurable: true, value: { applySelectionProfile: save } })
    const settings = useSettingsStore()
    settings.hydrate(mainSettings)
    const wrapper = mount(SelectionProfilePanel)
    const selection = wrapper.get('input[name="priority-mobility"][value="1"]')
    await selection.setValue(true)
    expect(settings.focusV2.methods.mobility).toBe(0)
    expect(save).not.toHaveBeenCalled()
    mainSettings = { ...mainSettings, paused: true }
    await wrapper.findAll('button').find(button => button.text() === 'Применить')!.trigger('click')
    await vi.waitFor(() => expect(settings.focusV2.methods.mobility).toBe(1))
    await nextTick()
    expect(settings.paused).toBe(true)
    expect(wrapper.text()).toContain('Профиль применён')
    wrapper.unmount()
  })

  it('keeps the user’s draft after a conflicting update and lets them review it again', async () => {
    const original = makeSettings()
    const changed = makeSettings({ pickerMode: 'push' })
    const save = vi.fn(async () => null)
    const snapshot = vi.fn(async () => ({ settings: changed }))
    Object.defineProperty(window, 'api', { configurable: true, value: { applySelectionProfile: save, getSnapshot: snapshot } })
    const settings = useSettingsStore()
    settings.hydrate(original)
    const wrapper = mount(SelectionProfilePanel)
    await wrapper.get('input[name="selection-strategy"][value="focus"]').setValue(true)
    expect(settings.pickerMode).toBe('balance')
    await wrapper.findAll('button').find(button => button.text() === 'Применить')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('Профиль изменился'))
    expect(settings.pickerMode).toBe('push')
    expect((wrapper.get<HTMLInputElement>('input[name="selection-strategy"][value="focus"]').element).checked).toBe(true)
    expect(wrapper.findAll('button').find(button => button.text() === 'Применить')!.attributes('disabled')).toBeUndefined()
    await wrapper.findAll('button').find(button => button.text() === 'Отменить')!.trigger('click')
    expect((wrapper.get<HTMLInputElement>('input[name="selection-strategy"][value="push"]').element).checked).toBe(true)
    expect(settings.pickerMode).toBe('push')
    wrapper.unmount()
  })
})
