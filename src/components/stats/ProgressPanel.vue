<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SectionTabs from '@/components/SectionTabs.vue'
import CalendarHeatmap from './CalendarHeatmap.vue'
import StatsPanel from './StatsPanel.vue'
import WeightCard from '@/components/weight/WeightCard.vue'
import PhotoGallery from '@/components/photos/PhotoGallery.vue'
import { useSessionsStore } from '@/stores/sessions'
import { useSettingsStore } from '@/stores/settings'
import { usePhotosStore } from '@/stores/photos'
import { useCustomExercisesStore } from '@/stores/custom-exercises'
import { EXERCISE_CATALOG } from '@shared/constants/exercises'
import { mergeCatalogs } from '@shared/domain/ai-proposal'

type ProgressSection = 'calendar' | 'stats' | 'weight' | 'photos'
const props = withDefaults(defineProps<{ now: Date; initialSection?: ProgressSection }>(), { initialSection: 'calendar' })
const emit = defineEmits<{ settings: []; section: [value: ProgressSection]; ai: [] }>()
const section = ref<ProgressSection>(props.initialSection)
watch(() => props.initialSection, value => { section.value = value })
watch(section, value => emit('section', value))
const sessions = useSessionsStore()
const settings = useSettingsStore()
const photos = usePhotosStore()
const custom = useCustomExercisesStore()
const catalog = computed(() => mergeCatalogs(EXERCISE_CATALOG, custom.entries))
const items = computed<{ id: ProgressSection; label: string }[]>(() => [{ id: 'calendar', label: 'Календарь' }, { id: 'stats', label: 'Статистика' }, ...(settings.weight.enabled ? [{ id: 'weight' as const, label: 'Вес' }] : []), ...(settings.photos.enabled ? [{ id: 'photos' as const, label: 'Фотографии' }] : [])])
const error = ref('')
const photoBusy = ref(false)
const statsPeriod = ref<'7' | '30' | '91' | 'all'>('all')
const statsSessions = computed(() => {
  if (statsPeriod.value === 'all') return sessions.history
  const start = new Date(props.now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - Number(statsPeriod.value) + 1)
  return sessions.history.filter(session => {
    const time = Date.parse(session.completedAt ?? session.triggeredAt)
    return time >= start.getTime() && time <= props.now.getTime()
  })
})
async function addPhoto(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  photoBusy.value = true
  error.value = ''
  try {
    if (!await photos.add(file)) throw new Error('Photo not saved')
  } catch (cause) {
    console.warn('[progress] photo upload failed', cause)
    error.value = 'Не удалось добавить фото. Выберите JPEG, PNG или WebP размером до 8 МБ.'
  } finally { photoBusy.value = false; input.value = '' }
}
async function enableDiary(kind: 'weight' | 'photos'): Promise<void> {
  error.value = ''
  try {
    if (kind === 'weight') await settings.setWeightEnabled(true)
    else { await settings.setPhotosEnabled(true); await photos.refresh() }
    section.value = kind
  } catch (cause) { console.warn('[progress] enable diary failed', cause); error.value = 'Не удалось подключить дневник. Попробуйте ещё раз.' }
}
async function disableDiary(kind: 'weight' | 'photos'): Promise<void> {
  error.value = ''
  try {
    if (kind === 'weight') await settings.setWeightEnabled(false)
    else await settings.setPhotosEnabled(false)
    section.value = 'calendar'
  } catch (cause) { console.warn('[progress] disable diary failed', cause); error.value = 'Не удалось отключить дневник. Попробуйте ещё раз.' }
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3"><h1 class="text-2xl font-semibold">Твой прогресс</h1><button type="button" class="setting-chip" @click="emit('ai')">Разобрать прогресс с ИИ →</button></div>
  <SectionTabs v-model="section" :items="items" label="Разделы прогресса">
    <section v-if="section === 'calendar'" class="settings-card space-y-4"><h2 class="text-sm font-semibold text-white">Активность за 13 недель</h2><CalendarHeatmap :sessions="sessions.history" :catalog="catalog" :now="now" /></section>
    <section v-else-if="section === 'stats'" class="settings-card space-y-4"><h2 class="text-sm font-semibold text-white">Твоя статистика</h2><fieldset class="mmo-segments"><legend class="sr-only">Период статистики</legend><label v-for="period in [{ id: '7', label: '7 дней' }, { id: '30', label: '30 дней' }, { id: '91', label: '13 недель' }, { id: 'all', label: 'Всё время' }]" :key="period.id"><input v-model="statsPeriod" type="radio" name="stats-period" :value="period.id"><span>{{ period.label }}</span></label></fieldset><StatsPanel :sessions="statsSessions" :catalog="catalog" :now="now" /></section>
    <WeightCard v-else-if="section === 'weight' && settings.weight.enabled" />
    <section v-else-if="section === 'photos' && settings.photos.enabled" class="settings-card space-y-4"><h2 class="text-sm font-semibold text-white">Фото прогресса</h2><label class="block text-sm">Добавить фото <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="photoBusy" class="mt-2 block w-full" @change="addPhoto"></label><PhotoGallery :photos="photos.entries" @remove="photos.remove" /></section>
    <section v-else class="settings-card space-y-3"><h2 class="text-sm font-semibold text-white">{{ section === 'weight' ? 'История веса' : 'Фото прогресса' }}</h2><p class="text-sm text-slate-400">Подключи дневник, когда он понадобится.</p><button type="button" class="setting-chip" @click="enableDiary(section === 'weight' ? 'weight' : 'photos')">Подключить дневник</button></section>
  </SectionTabs>
  <div class="flex flex-wrap gap-3 text-sm"><span class="text-slate-400">Личный дневник</span><button v-if="!settings.weight.enabled" type="button" class="setting-chip" @click="enableDiary('weight')">Подключить вес</button><button v-else type="button" class="setting-chip" @click="disableDiary('weight')">Отключить вес</button><button v-if="!settings.photos.enabled" type="button" class="setting-chip" @click="enableDiary('photos')">Подключить фотографии</button><button v-else type="button" class="setting-chip" @click="disableDiary('photos')">Отключить фотографии</button></div>
  <p v-if="error" role="alert" class="text-sm text-red-300">{{ error }}</p>
</template>
