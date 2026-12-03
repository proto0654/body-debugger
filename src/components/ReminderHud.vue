<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { nowMs } from '@shared/domain/clock'
import { emptyPlaybackCoordinatorState, playbackBlocksReminders } from '@shared/domain/playback-coordinator'
import { trayRingFill, TRAY_WARNING_MS } from '@shared/domain/tray-countdown'
import { useReminderStore } from '@/stores/reminder'
import { useSettingsStore } from '@/stores/settings'

const reminder = useReminderStore()
const settings = useSettingsStore()
const now = ref(nowMs())
const playback = ref(emptyPlaybackCoordinatorState())
const busy = ref(false)
const error = ref('')
const pause = computed(() => settings.paused)
const timer = computed(() => reminder.nextTriggerAt ? Date.parse(reminder.nextTriggerAt) : null)
const remaining = computed(() => timer.value === null ? null : Math.max(0, timer.value - now.value))
const blocked = computed(() => playbackBlocksReminders(playback.value, now.value))
const label = computed(() => {
  if (blocked.value) return playback.value.busy ? 'На время просмотра истории' : 'Пауза после просмотра'
  if (reminder.holdReason === 'popup') return 'Разминка открыта'
  if (pause.value) return 'Напоминания на паузе'
  if (reminder.holdReason === 'away') return 'Ожидание возвращения'
  if (remaining.value === null) return 'Ожидание расписания'
  return remaining.value > 0 ? 'До напоминания' : 'Пора размяться'
})
const showCountdown = computed(() => !blocked.value && !pause.value && !reminder.holdReason && remaining.value !== null && remaining.value > 0)
const time = computed(() => {
  const seconds = Math.ceil((remaining.value ?? 0) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const fill = computed(() => trayRingFill({
  now: now.value, anchorAt: reminder.countdownAnchorAt ? Date.parse(reminder.countdownAnchorAt) : null,
  dueAt: timer.value, heldProgress: reminder.heldProgress, paused: pause.value, popupOpen: reminder.holdReason === 'popup'
}))
let clock: ReturnType<typeof setInterval>
let unsubscribe: (() => void) | undefined
let playbackEvent = false
onMounted(() => {
  clock = setInterval(() => { now.value = nowMs() }, 1000)
  unsubscribe = window.api?.onPlaybackChanged?.(state => { playbackEvent = true; playback.value = state })
  void window.api?.getPlaybackState?.().then(state => { if (!playbackEvent) playback.value = state }).catch(console.warn)
})
onBeforeUnmount(() => { clearInterval(clock); unsubscribe?.() })

async function setPause(): Promise<void> {
  busy.value = true
  error.value = ''
  try { await settings.togglePause() }
  catch { error.value = 'Не удалось изменить состояние напоминаний.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="reminder-hud" :class="{ 'reminder-hud--soon': showCountdown && (remaining ?? Infinity) <= TRAY_WARNING_MS }">
    <span class="reminder-ring" :style="{ '--ring-progress': `${fill * 100}%` }" aria-hidden="true"></span>
    <div><p>{{ label }}</p><strong v-if="showCountdown">{{ time }}</strong></div>
    <button type="button" class="setting-chip reminder-pause" :disabled="busy" @click="setPause">{{ pause ? 'Возобновить' : 'Пауза' }}</button>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
  </div>
</template>
