<script setup lang="ts">
import { computed, ref } from 'vue'
import { EXERCISE_SETS, exerciseSet, matchesExerciseSet } from '@shared/constants/exercise-sets'
import { exerciseUnavailableReason } from '@shared/domain/exercise-start'
import { useCatalogStore } from '@/stores/catalog'
import { useQueueStore } from '@/stores/queue'
import { useSettingsStore } from '@/stores/settings'

const settings = useSettingsStore()
const catalog = useCatalogStore()
const queue = useQueueStore()
const busy = ref(false)
const error = ref('')
const availability = computed(() => {
  const snapshot = settings.asSettings()
  return EXERCISE_SETS.map(set => {
    const matches = catalog.resolved.filter(exercise => matchesExerciseSet(set, exercise))
    const reasons = matches.map(exercise => exerciseUnavailableReason(exercise, snapshot, queue.queue))
    const count = reasons.filter(reason => reason === null).length
    const reason = reasons.length && reasons.every(item => item === reasons[0])
      ? reasons[0]
      : 'Проверьте место, инвентарь и ограничения.'
    return { ...set, count, reason }
  })
})
const selected = computed(() => {
  const { primary, accent } = settings.exerciseBuild
  return availability.value.filter(set => set.id === primary || set.id === accent)
})

async function select(slot: 'primary' | 'accent', event: Event): Promise<void> {
  const control = event.target as HTMLSelectElement
  busy.value = true
  error.value = ''
  try { await settings.setExerciseBuild({ ...settings.exerciseBuild, [slot]: control.value || null }) }
  catch {
    control.value = settings.exerciseBuild[slot] ?? ''
    error.value = 'Не удалось сохранить билд. Попробуйте ещё раз.'
  } finally { busy.value = false }
}
</script>

<template>
  <details class="settings-card space-y-3">
    <summary class="cursor-pointer text-sm" data-testid="exercise-build">
      <strong>Билд</strong>
      <span class="ml-2 text-slate-300">{{ exerciseSet(settings.exerciseBuild.primary)?.title ?? 'Свободный подбор' }}</span>
      <span v-if="settings.exerciseBuild.accent" class="text-slate-400"> + {{ exerciseSet(settings.exerciseBuild.accent)?.title }}</span>
      <span v-if="selected.some(set => !set.count)" class="ml-2 text-amber-300">Нет подходящих движений в одной из тем</span>
    </summary>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="grid gap-1 text-sm">Основной сет
        <select class="w-full" :value="settings.exerciseBuild.primary ?? ''" :disabled="busy" @change="select('primary', $event)">
          <option value="">Свободный подбор</option>
          <option v-for="set in availability" :key="set.id" :value="set.id">{{ set.title }} · {{ set.count }}</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm">Дополнительный акцент
        <select class="w-full" :value="settings.exerciseBuild.accent ?? ''" :disabled="busy || !settings.exerciseBuild.primary" @change="select('accent', $event)">
          <option value="">Без акцента</option>
          <option v-for="set in availability.filter(item => item.id !== settings.exerciseBuild.primary)" :key="set.id" :value="set.id">{{ set.title }} · {{ set.count }}</option>
        </select>
      </label>
    </div>
    <div v-for="set in selected" :key="set.id" class="text-xs text-slate-300">
      <strong>{{ set.title }}</strong> · {{ set.description }}
      <p v-if="!set.count" class="text-amber-300">{{ set.reason }}</p>
    </div>
    <p v-if="error" role="alert" class="text-xs text-red-300">{{ error }}</p>
  </details>
</template>
