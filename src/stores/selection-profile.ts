import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { applySelectionProfile, selectionProfile, selectionProfileChange, type SelectionProfileChange } from '@shared/domain/selection-profile'
import { rendererApi } from '@/renderer-api'
import { useExerciseStartStore } from './exercise-start'
import { useSettingsStore } from './settings'

export const useSelectionProfileStore = defineStore('selectionProfile', () => {
  const settings = useSettingsStore()
  const current = computed(() => selectionProfile(settings.asSettings()))
  const base = shallowRef(current.value)
  const draft = ref(structuredClone(base.value))
  const busy = ref(false)
  const message = ref('')
  const error = ref('')
  const change = computed(() => selectionProfileChange(base.value, draft.value))
  const dirty = computed(() => Object.keys(change.value.after).length > 0)
  const previewSettings = computed(() => applySelectionProfile(settings.asSettings(), change.value.after))

  function reset(): void {
    base.value = current.value
    draft.value = structuredClone(base.value)
    message.value = ''
    error.value = ''
  }

  watch(current, () => { if (!dirty.value && !busy.value) reset() }, { flush: 'sync' })

  async function apply(): Promise<void> {
    if (!dirty.value || busy.value) return
    busy.value = true
    error.value = ''
    message.value = ''
    try {
      const api = rendererApi()
      if (!api?.applySelectionProfile) throw new Error('Selection profile bridge unavailable')
      const payload = JSON.parse(JSON.stringify(change.value)) as SelectionProfileChange
      const snapshot = await api.applySelectionProfile(payload)
      if (!snapshot) {
        settings.hydrate((await api.getSnapshot()).settings)
        reset()
        Object.assign(draft.value, payload.after)
        error.value = 'Профиль изменился. Проверьте обновлённый предпросмотр перед применением.'
        return
      }
      settings.hydrate(snapshot.settings)
      reset()
      message.value = 'Профиль применён'
      void useExerciseStartStore().refresh()
    } catch (cause) {
      console.warn('[selection-profile] apply failed', cause)
      error.value = 'Профиль не сохранён. Правки остались в предпросмотре.'
    } finally { busy.value = false }
  }

  return { draft, dirty, busy, error, message, previewSettings, reset, apply }
})
