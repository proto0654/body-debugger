<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ZONE_LABELS, METHOD_LABELS, ZONES, METHODS } from '@shared/constants/catalog-axes'
import type { Method, Zone } from '@shared/types/exercise-v2'
import { useCatalogStore } from '@/stores/catalog'
import { useQueueStore } from '@/stores/queue'

const props = defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ edit: [] }>()
const catalog = useCatalogStore()
const queue = useQueueStore()
const query = ref('')
const selected = ref<number | null>(null)
const available = computed(() => catalog.resolved.filter(exercise => !catalog.unavailableReason(exercise.id) && exercise.title.toLocaleLowerCase('ru').includes(query.value.trim().toLocaleLowerCase('ru'))))
const error = ref('')
const busy = ref(false)
async function save(action: () => Promise<void>): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (cause) { console.warn('[queue-strip] save failed', cause); error.value = 'Не удалось сохранить план. Проверьте текущий порядок перерывов и попробуйте ещё раз.' }
  finally { busy.value = false }
}

onMounted(() => {
  if (!props.compact) void queue.refresh()
})
watch(() => JSON.stringify(queue.queue), () => { if (!busy.value) selected.value = null })

function titleOf(id: string): string {
  return catalog.resolved.find((ex) => ex.id === id)?.title ?? id
}

function slotLabel(index: number): string {
  const slot = queue.queue.slots[index]
  if (!slot || slot.kind === 'empty') return 'Автоподбор'
  if (slot.kind === 'pin') {
    const title = titleOf(slot.exerciseId)
    return catalog.unavailableReason(slot.exerciseId) ? `${title} · недоступно` : title
  }
  if (slot.axis === 'zone') return `зона: ${ZONE_LABELS[slot.key as Zone]}`
  return `метод: ${METHOD_LABELS[slot.key as Method]}`
}

async function moveToSlot(exerciseId: string, index: number): Promise<void> {
  await save(() => queue.pinExercise(exerciseId, index))
}

async function setConstraint(index: number, axis: 'zone' | 'method', key: string): Promise<void> {
  await save(() => queue.setSlot(index, { kind: 'constraint', axis, key: key as Zone | Method }))
}

function openSlot(index: number): void {
  selected.value = selected.value === index ? null : index
  query.value = ''
}
</script>

<template>
  <section class="mmo-panel queue-panel" data-testid="queue-strip" aria-label="Очередь следующих перерывов">
    <header class="queue-heading">
      <h2>Следующие перерывы</h2>
      <button v-if="compact" type="button" class="character-portal" @click="emit('edit')">Изменить план →</button>
    </header>
    <p v-if="error" role="alert" class="text-sm text-red-300">{{ error }}</p>
    <ol class="mmo-slot-grid">
      <li v-for="(_, index) in queue.queue.slots" :key="index">
        <div v-if="compact" class="mmo-slot"><small>{{ index === 0 ? 'Ближайший' : `Перерыв ${index + 1}` }}</small><strong>{{ slotLabel(index) }}</strong></div>
        <button v-else type="button" class="mmo-slot w-full" :disabled="busy" :aria-expanded="selected === index" @click="openSlot(index)">
          <small>{{ index === 0 ? 'Ближайший' : `Перерыв ${index + 1}` }}</small><strong>{{ slotLabel(index) }}</strong>
        </button>
      </li>
    </ol>
    <fieldset v-if="!compact && selected !== null" :disabled="busy" class="queue-editor space-y-3">
      <legend>Перерыв {{ selected + 1 }} · {{ slotLabel(selected) }}</legend>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="setting-chip" @click="save(() => queue.clearSlot(selected!))">Автоподбор</button>
        <button type="button" class="setting-chip" :disabled="selected === 0" @click="save(() => queue.moveSlot(selected!, selected! - 1))">Перенести раньше</button>
        <button type="button" class="setting-chip" :disabled="selected === queue.queue.slots.length - 1" @click="save(() => queue.moveSlot(selected!, selected! + 1))">Перенести позже</button>
      </div>
      <details>
        <summary>Задать зону или вид упражнения</summary>
        <div class="mmo-theme-picker mt-2">
          <button v-for="zone in ZONES" :key="zone" type="button" class="mmo-slot" @click="setConstraint(selected, 'zone', zone)"><small>Зона</small>{{ ZONE_LABELS[zone] }}</button>
          <button v-for="method in METHODS" :key="method" type="button" class="mmo-slot" @click="setConstraint(selected, 'method', method)"><small>Вид упражнения</small>{{ METHOD_LABELS[method] }}</button>
        </div>
      </details>
      <details>
        <summary>Закрепить упражнение</summary>
        <label class="mt-2 grid gap-1">Найти по названию <input v-model="query" type="search"></label>
        <div class="mmo-theme-picker queue-exercise-list mt-2">
          <button v-for="exercise in available" :key="exercise.id" type="button" class="mmo-slot" @click="moveToSlot(exercise.id, selected)">{{ exercise.emojiFallback }} {{ exercise.title }}</button>
          <p v-if="!available.length" class="text-sm text-slate-300">Нет подходящих упражнений.</p>
        </div>
      </details>
    </fieldset>
    <p v-if="!compact && queue.queue.excludeToday.length" class="text-sm text-slate-300">Не сегодня · {{ queue.queue.excludeToday.map(titleOf).join(', ') }}</p>
  </section>
</template>
