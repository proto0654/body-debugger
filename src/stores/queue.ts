import { defineStore } from 'pinia'
import { nowDate } from '@shared/domain/clock'
import { computed, ref } from 'vue'
import {
  emptyQueue,
  localDayIso,
  normalizeQueue,
  QUEUE_SLOT_DEFAULT,
  queueSummaryLabel,
  type BreakQueue,
  type QueueSlot
} from '@shared/domain/queue'
import { useCatalogStore } from '@/stores/catalog'

export const useQueueStore = defineStore('breakQueue', () => {
  const queue = ref<BreakQueue>(emptyQueue())
  let revision = 0

  const summary = computed(() => {
    const catalog = useCatalogStore()
    return queueSummaryLabel(queue.value, (id) => catalog.resolved.find((ex) => ex.id === id)?.title)
  })

  async function refresh(): Promise<void> {
    const request = ++revision
    try {
      const payload = await window.api?.getBreakQueue?.()
      if (payload && request === revision) {
        queue.value = normalizeQueue(payload, localDayIso(nowDate()))
      }
    } catch (cause) {
      console.warn('[queue] getBreakQueue unavailable', cause)
    }
  }

  async function persist(next: BreakQueue): Promise<void> {
    const day = localDayIso(nowDate())
    const saved = await window.api?.saveBreakQueue?.(normalizeQueue(next, day), normalizeQueue(queue.value, day))
    if (!saved) {
      await refresh()
      throw new Error('Queue changed or bridge unavailable')
    }
    revision++
    queue.value = normalizeQueue(saved, day)
  }

  async function setSlot(index: number, slot: QueueSlot): Promise<void> {
    const slots = [...queue.value.slots]
    while (slots.length <= index) slots.push({ kind: 'empty' })
    slots[index] = slot
    await persist({ ...queue.value, slots: slots.slice(0, 5) })
  }

  async function clearSlot(index: number): Promise<void> {
    await setSlot(index, { kind: 'empty' })
  }

  async function moveSlot(index: number, target: number): Promise<void> {
    const slots = [...queue.value.slots]
    if (!slots[index] || !slots[target]) return
    const moved = slots.splice(index, 1)[0]!
    slots.splice(target, 0, moved)
    await persist({ ...queue.value, slots })
  }

  async function pinExercise(exerciseId: string, index = 0): Promise<void> {
    await setSlot(index, { kind: 'pin', exerciseId })
  }

  async function excludeToday(exerciseId: string): Promise<void> {
    const day = localDayIso(nowDate())
    const excludeTodayIds = queue.value.excludeDay === day ? [...queue.value.excludeToday] : []
    if (!excludeTodayIds.includes(exerciseId)) excludeTodayIds.push(exerciseId)
    await persist({ ...queue.value, excludeToday: excludeTodayIds, excludeDay: day })
  }

  async function ensureSlots(count = QUEUE_SLOT_DEFAULT): Promise<void> {
    const slots = [...queue.value.slots]
    while (slots.length < count) slots.push({ kind: 'empty' })
    await persist({ ...queue.value, slots: slots.slice(0, 5) })
  }

  return {
    queue,
    summary,
    refresh,
    persist,
    setSlot,
    clearSlot,
    moveSlot,
    pinExercise,
    excludeToday,
    ensureSlots
  }
})
