<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { LIMITATIONS, LIMITATION_LABELS, METHODS, METHOD_LABELS, ZONES, ZONE_LABELS } from '@shared/constants/catalog-axes'
import { EQUIPMENT_CATALOG } from '@shared/constants/equipment'
import { EXERCISE_SETS, exerciseSet, matchesExerciseSet, normalizeExerciseBuild } from '@shared/constants/exercise-sets'
import { nowDate } from '@shared/domain/clock'
import { cyclePickInput } from '@shared/domain/exercise-picker'
import { exerciseFilterReason, explainPick, type FilterReason } from '@shared/domain/picker'
import { PICKER_MODES, PICKER_MODE_LABELS } from '@shared/domain/preferences'
import { applyQueue } from '@shared/domain/queue'
import type { FocusLevel, Limitation, Method, ProfileShift, Zone } from '@shared/types/exercise-v2'
import type { AppSettings, ExerciseLocation } from '@shared/types/settings'
import { useCatalogStore } from '@/stores/catalog'
import { useQueueStore } from '@/stores/queue'
import { useRuntimeStore } from '@/stores/runtime'
import { useSelectionProfileStore } from '@/stores/selection-profile'
import { useSessionsStore } from '@/stores/sessions'
import { useSettingsStore } from '@/stores/settings'
import ProfilePriorityRow from './ProfilePriorityRow.vue'

const profile = useSelectionProfileStore()
const settings = useSettingsStore()
const catalog = useCatalogStore()
const sessions = useSessionsStore()
const queue = useQueueStore()
const runtime = useRuntimeStore()
const place = ref<ExerciseLocation>(settings.location.active)
const themeSlot = ref<'primary' | 'accent' | null>(null)
const now = ref(nowDate())
let clock: ReturnType<typeof setInterval>
watch(() => runtime.revision, () => { now.value = nowDate() })
onMounted(() => { clock = setInterval(() => { now.value = nowDate() }, 15_000) })
onBeforeUnmount(() => clearInterval(clock))

const places = [{ id: 'home', title: 'Дом' }, { id: 'office', title: 'Офис' }] as const
const conditions = [
  { key: 'quiet', label: 'Тихие упражнения' },
  { key: 'noSweat', label: 'Без пота' },
  { key: 'noFloor', label: 'Без упражнений на полу' }
] as const
const strategies = {
  balance: 'Распределять нагрузку по зонам и методам.',
  rotation: 'Перебирать зоны по кругу.',
  focus: 'Сильнее учитывать выбранные приоритеты.',
  push: 'Чаще выбирать самую недогруженную зону.'
}
const filterLabels: Record<FilterReason, string> = {
  inventory: 'Инвентарь', intensityCap: 'Интервал и нагрузка', avoidIf: 'Личные ограничения',
  context: 'Условия места', archived: 'Скрытые упражнения'
}
const rows = [
  ...ZONES.map(key => ({ axis: 'zone' as const, key, label: ZONE_LABELS[key] })),
  ...METHODS.map(key => ({ axis: 'method' as const, key, label: METHOD_LABELS[key] }))
]
type Row = typeof rows[number]
const inventory = computed(() => place.value === 'home' ? profile.draft.inventory : profile.draft.office.inventory)
const placeLabel = computed(() => place.value === 'home' ? 'Дом' : 'Офис')
const titles = computed(() => new Map(catalog.resolved.map(item => [item.id, item.title])))

function targets(source: AppSettings) {
  const input = cyclePickInput(catalog.resolved, { ...source, location: { ...settings.location, ...source.location, active: place.value } }, sessions.history, now.value)
  const pool = applyQueue(input, { ...queue.queue, slots: [] }).input
  const available = [] as typeof catalog.resolved
  const reasons = new Map<FilterReason, number>()
  for (const exercise of pool.catalog) {
    const reason = exerciseFilterReason(exercise, pool)
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    else available.push(exercise)
  }
  return { input, pool, available, reasons }
}

const before = computed(() => targets(settings.asSettings()))
const after = computed(() => targets(profile.previewSettings))
const newExamples = computed(() => {
  const ids = new Set(before.value.available.map(exercise => exercise.id))
  return after.value.available.filter(exercise => !ids.has(exercise.id)).slice(0, 3).map(exercise => exercise.title)
})
const removedExamples = computed(() => {
  const ids = new Set(after.value.available.map(exercise => exercise.id))
  return before.value.available.filter(exercise => !ids.has(exercise.id)).slice(0, 3).map(exercise => exercise.title)
})
const earlier = computed(() => explainPick(before.value.pool, 1).candidates)
const later = computed(() => explainPick(after.value.pool, 1).candidates)
const moreLikely = computed(() => {
  const previous = new Map(earlier.value.filter(item => !item.filteredBy).map(item => [item.id, item.probability]))
  return later.value.flatMap(item => {
    const old = previous.get(item.id)
    return old !== undefined && item.probability > old + 0.0001 ? [{ id: item.id, delta: item.probability - old }] : []
  }).sort((a, b) => b.delta - a.delta).slice(0, 3).map(item => titles.value.get(item.id) ?? item.id)
})
const queueEffect = computed(() => {
  const first = queue.queue.slots[0]
  if (!first || first.kind === 'empty' || place.value !== settings.location.active) return ''
  const planned = applyQueue(after.value.input, queue.queue)
  if (planned.forcedId) return `В ближайшем слоте закреплено «${titles.value.get(planned.forcedId) ?? planned.forcedId}».`
  if (planned.notes.some(note => note.reason !== 'exclude_today')) return 'Для ближайшего слота нет подходящего упражнения. Сработает автоподбор.'
  return 'Ближайший слот выбирает упражнение по своему условию.'
})
const themes = computed(() => EXERCISE_SETS.map(set => {
  const matches = after.value.available.filter(exercise => matchesExerciseSet(set, exercise))
  return { ...set, count: matches.length, examples: matches.slice(0, 2).map(exercise => exercise.title) }
}))

function chooseTheme(id: string | null): void {
  if (!themeSlot.value) return
  profile.draft.exerciseBuild = normalizeExerciseBuild({ ...profile.draft.exerciseBuild, [themeSlot.value]: id })
  themeSlot.value = null
}

function toggleEquipment(id: string, checked: boolean): void {
  inventory.value.items = checked ? [...inventory.value.items, id] : inventory.value.items.filter(item => item !== id)
}

function toggleLimitation(id: Limitation, checked: boolean): void {
  profile.draft.limitations = checked ? [...profile.draft.limitations, id] : profile.draft.limitations.filter(item => item !== id)
}

function level(row: Row): FocusLevel {
  return row.axis === 'zone' ? profile.draft.focusV2.zones[row.key as Zone] : profile.draft.focusV2.methods[row.key as Method]
}

function setLevel(row: Row, value: FocusLevel): void {
  if (row.axis === 'zone') profile.draft.focusV2.zones[row.key as Zone] = value
  else profile.draft.focusV2.methods[row.key as Method] = value
}

function userShift(row: Row): ProfileShift | undefined {
  return [...profile.draft.userShifts].reverse().find(shift => shift.axis === row.axis && shift.key === row.key && Date.parse(shift.until) > now.value.getTime())
}

const aiShifts = computed(() => profile.previewSettings.profileShifts.filter(shift => shift.source === 'llm' && Date.parse(shift.until) > now.value.getTime()))
const aiShiftSummary = computed(() => aiShifts.value.map(shift => {
  const label = shift.axis === 'zone' ? ZONE_LABELS[shift.key as Zone] : METHOD_LABELS[shift.key as Method]
  return `${label} до ${new Date(shift.until).toLocaleDateString('ru-RU')}`
}).join(', '))

function setShift(row: Row, shift: { level: Exclude<FocusLevel, 0>; until: string } | null): void {
  const remaining = profile.draft.userShifts.filter(value => value.axis !== row.axis || value.key !== row.key)
  profile.draft.userShifts = shift ? [...remaining, { ...shift, axis: row.axis, key: row.key, source: 'user' }] : remaining
}
</script>

<template>
  <div class="selection-workspace" data-testid="selection-profile">
    <div class="selection-controls">
      <fieldset class="mmo-panel space-y-3" :disabled="profile.busy" data-testid="inventory-controls">
        <legend class="mmo-legend">Место и условия</legend>
        <div class="mmo-segments" role="group" aria-label="Условия какого места показать">
          <label v-for="item in places" :key="item.id"><input v-model="place" type="radio" name="profile-place" :value="item.id"><span>{{ item.title }}</span></label>
        </div>
        <div v-if="place === 'office'" class="mmo-checks">
          <label v-for="condition in conditions" :key="condition.key"><input v-model="profile.draft.office[condition.key]" type="checkbox">{{ condition.label }}</label>
        </div>
        <label class="inline-flex items-center gap-2"><input v-model="inventory.enabled" type="checkbox"> Учитывать инвентарь</label>
        <div v-if="inventory.enabled" class="mmo-checks">
          <label v-for="item in EQUIPMENT_CATALOG" :key="item.id">
            <input type="checkbox" :checked="inventory.items.includes(item.id)" @change="toggleEquipment(item.id, ($event.target as HTMLInputElement).checked)">
            <span aria-hidden="true">{{ item.emoji }}</span>{{ item.title }}
          </label>
        </div>
        <details>
          <summary class="text-slate-300">Личные ограничения <span v-if="profile.draft.limitations.length">· {{ profile.draft.limitations.length }}</span></summary>
          <p class="mb-2 mt-2 text-sm text-slate-400">Исключать упражнения с отметками для выбранных зон.</p>
          <div class="mmo-checks">
            <label v-for="item in LIMITATIONS" :key="item"><input type="checkbox" :checked="profile.draft.limitations.includes(item)" @change="toggleLimitation(item, ($event.target as HTMLInputElement).checked)">{{ LIMITATION_LABELS[item] }}</label>
          </div>
        </details>
      </fieldset>

      <fieldset class="mmo-panel" :disabled="profile.busy" data-testid="picker-mode-controls">
        <legend class="mmo-legend">Стратегия</legend>
        <div class="mmo-radio-cards">
          <label v-for="mode in PICKER_MODES" :key="mode">
            <input v-model="profile.draft.pickerMode" type="radio" name="selection-strategy" :value="mode">
            <strong>{{ mode === 'rotation' ? 'По кругу' : PICKER_MODE_LABELS[mode] }}</strong><span>{{ strategies[mode] }}</span>
          </label>
        </div>
      </fieldset>

      <fieldset class="mmo-panel space-y-3" :disabled="profile.busy" data-testid="exercise-build">
        <legend class="mmo-legend">Темы разминок</legend>
        <div class="mmo-slot-grid">
          <button type="button" class="mmo-slot" :aria-expanded="themeSlot === 'primary'" @click="themeSlot = themeSlot === 'primary' ? null : 'primary'">
            <small>Основная тема</small><strong>{{ exerciseSet(profile.draft.exerciseBuild.primary)?.title ?? 'Свободный подбор' }}</strong>
          </button>
          <button type="button" class="mmo-slot" :disabled="!profile.draft.exerciseBuild.primary" :aria-expanded="themeSlot === 'accent'" @click="themeSlot = themeSlot === 'accent' ? null : 'accent'">
            <small>Дополнительный акцент</small><strong>{{ exerciseSet(profile.draft.exerciseBuild.accent)?.title ?? (profile.draft.exerciseBuild.primary ? 'Без акцента' : 'Сначала выбери тему') }}</strong>
          </button>
        </div>
        <div v-if="themeSlot" class="mmo-theme-picker" :aria-label="themeSlot === 'primary' ? 'Основная тема' : 'Дополнительный акцент'">
          <button type="button" class="mmo-slot" @click="chooseTheme(null)">{{ themeSlot === 'primary' ? 'Свободный подбор' : 'Без акцента' }}</button>
          <button v-for="theme in themes.filter(item => themeSlot !== 'accent' || item.id !== profile.draft.exerciseBuild.primary)" :key="theme.id" type="button" class="mmo-slot" @click="chooseTheme(theme.id)">
            <strong>{{ theme.title }}</strong><small>Подходит в выбранном месте: {{ theme.count }}</small><span>{{ theme.examples.join(' · ') || theme.description }}</span>
          </button>
        </div>
        <p v-for="theme in themes.filter(item => !item.count && [profile.draft.exerciseBuild.primary, profile.draft.exerciseBuild.accent].includes(item.id))" :key="theme.id" class="text-sm text-amber-300">«{{ theme.title }}» · пока нет подходящих упражнений.</p>
      </fieldset>

      <fieldset class="mmo-panel" :disabled="profile.busy" data-testid="focus-controls">
        <legend class="mmo-legend">Приоритеты</legend>
        <p v-if="aiShifts.length" class="mb-2 text-sm text-slate-300">Действуют акценты ИИ: {{ aiShiftSummary }}.</p>
        <template v-for="axis in ['zone', 'method'] as const" :key="axis">
          <h3 class="priority-group">{{ axis === 'zone' ? 'Зоны тела' : 'Виды упражнений' }}</h3>
          <ProfilePriorityRow v-for="row in rows.filter(item => item.axis === axis)" :key="row.key" :label="row.label" :name="`priority-${row.key}`" :level="level(row)" :shift="userShift(row)" :now="now" @level="setLevel(row, $event)" @shift="setShift(row, $event)" />
        </template>
        <label class="mmo-range mt-4">
          <span>Следование приоритетам <output>{{ Math.round(profile.draft.profileStrength * 100) }}%</output></span>
          <input v-model.number="profile.draft.profileStrength" type="range" min="0" max="1" step="0.01">
          <span class="mmo-range-labels"><span>Слабое влияние</span><span>Сильное влияние</span></span>
        </label>
      </fieldset>
    </div>

    <aside class="selection-preview mmo-panel" aria-labelledby="selection-preview-title">
      <h2 id="selection-preview-title">{{ profile.dirty ? 'Предпросмотр' : 'Действующий профиль' }} · {{ placeLabel }}</h2>
      <div class="selection-result" aria-live="polite" aria-atomic="true">
        <p>Доступно <strong>{{ before.available.length === after.available.length ? after.available.length : `${before.available.length} → ${after.available.length}` }}</strong></p>
        <p v-if="newExamples.length"><strong>Станут доступны</strong> {{ newExamples.join(', ') }}</p>
        <p v-if="removedExamples.length"><strong>Будут исключены</strong> {{ removedExamples.join(', ') }}</p>
        <p v-if="moreLikely.length"><strong>Будут встречаться чаще</strong> {{ moreLikely.join(', ') }}</p>
        <p v-if="queueEffect">{{ queueEffect }}</p>
        <p v-if="!after.available.length">Нет подходящих упражнений для этих условий.</p>
        <details v-if="after.reasons.size">
          <summary>Причины исключения</summary>
          <ul><li v-for="[reason, count] in after.reasons" :key="reason">{{ filterLabels[reason] }} · {{ count }}</li></ul>
        </details>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="primary-action" :disabled="!profile.dirty || profile.busy" @click="profile.apply">{{ profile.busy ? 'Сохранение…' : 'Применить' }}</button>
        <button type="button" class="setting-chip" :disabled="!profile.dirty || profile.busy" @click="profile.reset">Отменить</button>
      </div>
      <p v-if="profile.error" role="alert" class="text-sm text-red-300">{{ profile.error }}</p>
      <p v-if="profile.message" role="status" class="text-sm text-emerald-300">{{ profile.message }}</p>
    </aside>
  </div>
</template>
