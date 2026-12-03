<script setup lang="ts">
import { computed } from 'vue'
import { FOCUS_LEVELS } from '@shared/constants/catalog-axes'
import { PROFILE_SHIFT_MAX_DAYS } from '@shared/constants/catalog-tuning'
import { localDayIso } from '@shared/domain/queue'
import type { FocusLevel, ProfileShift } from '@shared/types/exercise-v2'

const props = defineProps<{ label: string; name: string; level: FocusLevel; shift?: ProfileShift; now: Date }>()
const emit = defineEmits<{ level: [value: FocusLevel]; shift: [value: { level: Exclude<FocusLevel, 0>; until: string } | null] }>()
const labels = { '-1': 'Реже', 0: 'Обычно', 1: 'Чаще', 2: 'Намного чаще' } as const
const temporaryLevels = [-1, 1, 2] as const
const today = computed(() => localDayIso(props.now))
const lastDay = computed(() => localDayIso(new Date(props.now.getTime() + (PROFILE_SHIFT_MAX_DAYS - 1) * 86_400_000)))
const date = computed(() => props.shift ? localDayIso(new Date(props.shift.until)) : today.value)
const endOfDay = (day: string): string => new Date(`${day}T23:59:59.999`).toISOString()

function changeDate(event: Event): void {
  const day = (event.target as HTMLInputElement).value
  if (day >= today.value && day <= lastDay.value) emit('shift', { level: props.shift?.level ?? 1, until: endOfDay(day) })
}
</script>

<template>
  <div class="priority-row">
    <fieldset class="priority-lane">
      <legend>{{ label }}</legend>
      <div class="mmo-segments mmo-segments--priority">
        <label v-for="value in FOCUS_LEVELS" :key="value">
          <input type="radio" :name="name" :value="value" :checked="level === value" @change="emit('level', value)">
          <span>{{ labels[value] }}</span>
        </label>
      </div>
    </fieldset>
    <details class="priority-shift">
      <summary>{{ shift ? `${labels[shift.level]} до ${new Date(shift.until).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} · затем «${labels[level]}»` : 'Временный акцент' }}</summary>
      <div class="flex flex-wrap items-end gap-3 pt-2">
        <fieldset>
          <legend class="sr-only">Временный приоритет · {{ label }}</legend>
          <div class="mmo-segments">
            <label v-for="value in temporaryLevels" :key="value">
              <input type="radio" :name="`${name}-temporary`" :checked="shift?.level === value" @change="emit('shift', { level: value, until: endOfDay(date) })">
              <span>{{ labels[value] }}</span>
            </label>
          </div>
        </fieldset>
        <label class="grid gap-1">До конца дня
          <input type="date" :value="date" :min="today" :max="lastDay" @change="changeDate">
        </label>
        <button v-if="shift" type="button" class="setting-chip" @click="emit('shift', null)">Убрать акцент</button>
      </div>
    </details>
  </div>
</template>
