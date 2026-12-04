<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { nowDate } from '@shared/domain/clock'
import { reactionDuration } from '@shared/domain/reaction-timing'
import { characterJourney } from '@shared/domain/character-progress'
import { computeStreak } from '@shared/domain/streak'
import { localDateKey } from '@shared/domain/stats'
import { CHARACTER_BRANCH_LABELS, CHARACTER_STAGE_LABELS } from '@shared/constants/character'
import type { CharacterReactionEvent } from '@shared/domain/character-reaction'
import type { CharacterContext, ManualCharacterState } from '@shared/domain/character-context'
import CharacterSettingsPanel from '@/components/character/CharacterSettingsPanel.vue'
import CharacterJourney from '@/components/character/CharacterJourney.vue'
import CharacterChronicle from '@/components/character/CharacterChronicle.vue'
import CharacterPortrait from '@/components/character/CharacterPortrait.vue'
import ComicBubble from '@/components/character/ComicBubble.vue'
import LaboratoryHost from '@/debug/LaboratoryHost.vue'
import QueueStrip from '@/components/catalog/QueueStrip.vue'
import ReminderHud from '@/components/ReminderHud.vue'
import { useCharacterAppearanceStore } from '@/stores/character-appearance'
import { buildLabScenario, LAB_SCENARIOS, labSessionsAt, type LabScenarioId } from '@shared/domain/laboratory'
import type { ExerciseLocation } from '@shared/types/settings'
import ProgressPanel from '@/components/stats/ProgressPanel.vue'
import WeightCard from '@/components/weight/WeightCard.vue'
import SettingsPanel from '@/components/settings/SettingsPanel.vue'
import ExercisesPanel from '@/components/catalog/ExercisesPanel.vue'
import { useRuntimeStore } from '@/stores/runtime'
import { useProgressStore } from '@/stores/progress'
import { useCharacterStore } from '@/stores/character'
import { useSettingsStore } from '@/stores/settings'
import { useReminderStore } from '@/stores/reminder'
import { useSessionsStore } from '@/stores/sessions'
import { useQueueStore } from '@/stores/queue'
import { useCatalogStore } from '@/stores/catalog'
import { useDashboardNavigation } from '@/stores/dashboard-navigation'
import { useExerciseStartStore } from '@/stores/exercise-start'
import { useSelectionProfileStore } from '@/stores/selection-profile'
import type { DashboardTab } from '@shared/domain/dashboard-navigation'

const navigation = useDashboardNavigation()
const tab = computed(() => navigation.location.tab)
const section = computed(() => navigation.location.section)

const runtime = useRuntimeStore()
const progress = useProgressStore()
const character = useCharacterStore()
const settings = useSettingsStore()
const reminder = useReminderStore()
const sessions = useSessionsStore()
const breakQueue = useQueueStore()
const catalog = useCatalogStore()
const exerciseStart = useExerciseStartStore()
const appearance = useCharacterAppearanceStore()
const selectionProfile = useSelectionProfileStore()
const sceneMode = ref<'today' | 'appearance' | 'history' | 'development'>('today')
const sample = ref<{ id: LabScenarioId; title: string; sessions: CharacterContext['sessions'] } | null>(null)
const historyPose = ref<ManualCharacterState | null>(null)
const locationBusy = ref(false)
const onScene = computed(() => tab.value === 'today' || tab.value === 'character')
const portraitPack = computed(() => sceneMode.value === 'appearance' ? appearance.packId : settings.characterPackId)
const portraitBuild = computed(() => sceneMode.value === 'appearance'
  ? appearance.build
  : historyPose.value?.build ?? character.state.build)
const portraitStage = computed(() => historyPose.value?.stage ?? character.state.stage)
const portraitBranch = computed(() => historyPose.value?.branch ?? character.state.branch)
const portraitCondition = computed(() => historyPose.value?.condition ?? character.condition.level)
const speaking = computed(() => sceneMode.value === 'today' && reactionActive.value)

function showScene(mode: typeof sceneMode.value): void {
  if (sceneMode.value === mode && !sample.value) return
  if (sceneMode.value === 'appearance' && mode !== 'appearance') appearance.cancel()
  historyPose.value = null
  sample.value = null
  sceneMode.value = mode
}

function showSample(id?: LabScenarioId): void {
  const scenario = LAB_SCENARIOS.find(item => item.id === id)
  showScene('history')
  if (!scenario) return
  const plan = buildLabScenario(scenario.id, now.value, {
    ...settings.asSettings(),
    location: undefined,
    exerciseBuild: undefined,
    limitations: [],
    overrides: {}
  }, progress.$state)
  sample.value = { id: scenario.id, title: scenario.title, sessions: labSessionsAt(plan, plan.events.length - 1) }
}

async function changeLocation(location: ExerciseLocation): Promise<void> {
  locationBusy.value = true
  actionError.value = ''
  try {
    await settings.setExerciseLocation(location)
    await exerciseStart.refresh()
  } catch {
    actionError.value = 'Не удалось сохранить место разминки.'
  } finally { locationBusy.value = false }
}
const now = ref(nowDate())
const celebration = ref('')
const reactionActive = ref(false)
const actionError = ref('')
const laboratoryActive = computed(() => tab.value === 'settings' && section.value === 'laboratory')
const chronicleContext = computed<CharacterContext>(() => ({
  id: sample.value?.id ?? 'main',
  title: sample.value?.title ?? 'Личная история',
  sessions: sample.value?.sessions ?? sessions.history,
  packId: settings.characterPackId,
  build: progress.characterBuild,
  allowStart: !sample.value,
  manual: null
}))
const journey = computed(() => characterJourney(sessions.history))
const streak = computed(() => computeStreak(sessions.history, now.value))
const todayDone = computed(() => sessions.history.filter(session => session.status === 'done' && localDateKey(new Date(session.completedAt ?? session.triggeredAt)) === localDateKey(now.value)).length)
const dateLabel = computed(() => now.value.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' }))
const tabs: { id: DashboardTab; label: string }[] = [{ id: 'today', label: 'Сегодня' }, { id: 'exercises', label: 'Упражнения' }, { id: 'character', label: 'Персонаж' }, { id: 'progress', label: 'Прогресс' }]
const characterSections = [{ id: 'development', label: 'Путь героя' }, { id: 'appearance', label: 'Примерочная' }, { id: 'chronicle', label: 'Хроника' }]
let clock: ReturnType<typeof setInterval> | undefined
let reactionTimer: ReturnType<typeof setTimeout> | undefined
let unsubscribeNavigation: (() => void) | undefined
let unsubscribeCatalog: (() => void) | undefined
let unsubscribeLoop: (() => void) | undefined
watch([tab, section], ([currentTab, currentSection]) => {
  if (currentTab === 'character') {
    showScene(currentSection === 'chronicle' ? 'history' : currentSection === 'development' ? 'development' : 'appearance')
  } else showScene('today')
}, { immediate: true })
watch(() => localDateKey(now.value), () => { void breakQueue.refresh() })
function refreshClock(): void { now.value = nowDate() }
watch(() => runtime.revision, refreshClock, { flush: 'sync' })
watch(() => [settings.asSettings(), sessions.history, breakQueue.queue, now.value], () => { void exerciseStart.refresh() }, { deep: true })
onMounted(() => {
  resetReaction()
  void catalog.refresh()
  void breakQueue.refresh()
  void exerciseStart.refresh()
  clock = setInterval(refreshClock, 30_000)
  document.addEventListener('visibilitychange', refreshClock)
  window.addEventListener('hashchange', navigation.read)
  window.addEventListener('popstate', navigation.read)
  unsubscribeNavigation = window.api?.onNavigateDashboard?.(payload => navigation.navigate(payload.tab))
  unsubscribeLoop = window.api?.onLoopStateChanged?.(() => { void breakQueue.refresh() })
  unsubscribeCatalog = window.api?.onCatalogUpdated?.(payload => { catalog.applyCatalogFile(payload.catalog); void exerciseStart.refresh() })
})
onBeforeUnmount(() => {
  clearInterval(clock)
  clearTimeout(reactionTimer)
  document.removeEventListener('visibilitychange', refreshClock)
  window.removeEventListener('hashchange', navigation.read)
  window.removeEventListener('popstate', navigation.read)
  unsubscribeNavigation?.()
  unsubscribeCatalog?.()
  unsubscribeLoop?.()
})
function resetReaction(): void {
  reactionActive.value = false
  celebration.value = ''
  character.react(settings.paused ? 'paused' : 'welcome', journey.value.done)
}

function showReaction(event: CharacterReactionEvent, message = '', showFace = true): void {
  clearTimeout(reactionTimer)
  character.react(event, sessions.history.length)
  celebration.value = message
  reactionActive.value = showFace
  reactionTimer = setTimeout(resetReaction, reactionDuration(event))
}

watch([() => journey.value.stage, todayDone, () => streak.value.current, () => sessions.lastSession?.id],
  ([stage, done, days, lastId], [oldStage, oldDone, oldDays, oldId]) => {
    if (stage > oldStage) {
      showReaction('stage-up', `Новая форма: ${CHARACTER_STAGE_LABELS[stage]}`)
    } else if (done > oldDone) {
      if (days > oldDays && days > 1) showReaction('streak', `Дней подряд: ${days}. Продолжаем!`)
      else showReaction(done === 1 ? 'first-done' : 'done', done === 1
        ? 'Первая разминка сегодня. Начало положено!' : 'Ещё один перерыв в пользу себя.')
    } else if (lastId !== oldId) {
      const status = sessions.lastSession?.status
      if (status === 'skipped' || status === 'snoozed') showReaction(status, '', false)
    }
  }
)
watch(() => settings.paused, () => {
  clearTimeout(reactionTimer)
  resetReaction()
})
async function triggerReminder(): Promise<void> {
  actionError.value = ''
  try { await window.api.openPopup() }
  catch (cause) { console.warn('[dashboard] start failed', cause); actionError.value = 'Не удалось открыть разминку. Попробуйте ещё раз.' }
}
function openSection(id: DashboardTab): void {
  navigation.navigate(id, id === 'character' ? 'development' : undefined)
}

function startRecommendation(): void {
  if (reminder.holdReason === 'popup') void triggerReminder()
  else if (exerciseStart.recommendation) void exerciseStart.start({ source: 'recommendation', token: exerciseStart.recommendation.token })
}
</script>

<template>
  <div class="dashboard-app">
    <header class="dashboard-header"><p class="brand-label">BODY DEBUGGER</p><ReminderHud /></header>
    <div class="dashboard-layout">
      <aside class="dashboard-navigation">
        <nav aria-label="Разделы приложения"><button v-for="item in tabs" :key="item.id" type="button" :aria-current="tab === item.id ? 'page' : undefined" @click="openSection(item.id)">{{ item.label }}</button></nav>
        <button type="button" class="dashboard-settings-link" :aria-current="tab === 'settings' ? 'page' : undefined" @click="navigation.navigate('settings')">Настройки</button>
      </aside>
      <main class="dashboard-content space-y-5" :class="{ 'dashboard-content--laboratory': laboratoryActive }">
        <div v-if="selectionProfile.dirty && !(tab === 'exercises' && section === 'profile')" class="profile-draft-banner" role="status">
          <span>Есть черновик профиля подбора</span>
          <button type="button" class="setting-chip" @click="navigation.navigate('exercises', 'profile')">Продолжить настройку</button>
          <button type="button" class="setting-chip" :disabled="selectionProfile.busy" @click="selectionProfile.reset">Отменить правки</button>
        </div>
        <template v-if="onScene">
          <p v-if="tab === 'today'" class="text-sm capitalize text-slate-300">{{ dateLabel }}</p>
          <div v-else class="character-heading">
            <h1 class="text-2xl font-semibold">Персонаж</h1>
            <nav class="dashboard-tabs" aria-label="Разделы персонажа">
              <button v-for="item in characterSections" :key="item.id" type="button" :class="{ 'is-active': section === item.id }" :aria-current="section === item.id ? 'page' : undefined" @click="navigation.navigate('character', item.id)">{{ item.label }}</button>
            </nav>
          </div>
          <div v-if="celebration && tab === 'today'" class="achievement-banner" role="status" aria-live="polite">✦ {{ celebration }}</div>
          <section class="today-hero dashboard-character-scene" :class="{ 'today-briefing': tab === 'today' }" :data-testid="tab === 'today' ? 'today-hero' : undefined">
            <div class="hero-character" :class="{ 'hero-character--speaking': speaking }" :data-idle="!speaking" data-testid="character-scene">
              <ComicBubble v-if="sceneMode === 'today'" class="hero-speech" :animation-id="character.reaction.animationId" :variant="character.reaction.variant" :decoration="character.reaction.decoration" :caption="character.reaction.caption" :tone="character.reaction.tone" />
              <CharacterPortrait :pack-id="portraitPack" :reaction-id="speaking ? character.reaction.animationId : undefined" size="xl" :variant="speaking ? 'face' : 'body'" :show-label="false" :stage="portraitStage" :branch="portraitBranch" :build="portraitBuild" :emotion="historyPose?.emotion ?? character.emotion" :condition="portraitCondition" />
              <span class="character-badge">Форма {{ portraitStage + 1 }} / 6 · {{ CHARACTER_BRANCH_LABELS[portraitBranch] }}</span>
              <button v-if="tab === 'today'" type="button" class="character-portal" @click="openSection('character')">Мой персонаж →</button>
              <p v-if="sceneMode === 'appearance' && appearance.dirty" class="mt-1 text-xs text-emerald-400">Примерка</p>
              <p v-if="sceneMode === 'history'" class="mt-1 text-xs text-amber-300">{{ sample ? `Пример · ${sample.title}` : 'Личная история' }}</p>
            </div>
            <div v-if="tab === 'today'" class="hero-copy space-y-4">
              <div class="today-location">
                <fieldset class="mmo-segments" :disabled="locationBusy">
                  <legend class="sr-only">Место разминки</legend>
                  <label><input type="radio" name="today-place" :checked="settings.location.active === 'home'" @change="changeLocation('home')"><span>Дом</span></label>
                  <label><input type="radio" name="today-place" :checked="settings.location.active === 'office'" @change="changeLocation('office')"><span>Офис</span></label>
                </fieldset>
                <button type="button" class="character-portal" @click="navigation.navigate('exercises', 'profile')">Настроить подбор →</button>
              </div>
              <div>
                <p class="today-kicker">{{ reminder.holdReason === 'popup' ? 'Текущая разминка' : 'Ближайшая разминка' }}</p>
                <h1 class="today-exercise-title">{{ reminder.holdReason === 'popup' ? 'Попап открыт' : exerciseStart.recommendation?.exercise.title ?? 'Разминка' }}</h1>
                <p v-if="exerciseStart.recommendation && reminder.holdReason !== 'popup'" class="text-sm tabular-nums text-slate-300">{{ exerciseStart.recommendation.exercise.durationSec }} сек на {{ exerciseStart.recommendation.exercise.timer?.perSide || exerciseStart.recommendation.exercise.perSide ? 'сторону' : 'упражнение' }}</p>
              </div>
              <p v-if="exerciseStart.recommendation && reminder.holdReason !== 'popup'" class="max-w-lg text-sm leading-relaxed text-slate-300">{{ exerciseStart.recommendation.exercise.description }}</p>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" class="primary-action" :disabled="locationBusy || exerciseStart.busy || (!exerciseStart.recommendation && reminder.holdReason !== 'popup')" @click="startRecommendation">{{ reminder.holdReason === 'popup' ? 'К открытой разминке' : 'Размяться сейчас' }}</button>
                <button v-if="exerciseStart.recommendation && reminder.holdReason !== 'popup'" type="button" class="setting-chip" @click="navigation.navigate('exercises', 'library', { exerciseId: exerciseStart.recommendation.exercise.id })">Как выполнять</button>
                <button type="button" class="setting-chip" @click="navigation.navigate('exercises')">Выбрать другое</button>
              </div>
              <p v-if="exerciseStart.error" role="alert" class="text-sm text-red-300">{{ exerciseStart.error }} <button type="button" class="underline" @click="exerciseStart.refresh">Обновить</button></p>
            </div>
            <CharacterSettingsPanel v-else-if="sceneMode === 'appearance'" class="scene-fitting" :preview="false" />
            <div v-else-if="sceneMode === 'development'" class="hero-copy space-y-4">
              <p class="text-sm text-slate-300" data-testid="character-condition">{{ character.conditionLabel }}</p>
              <CharacterJourney />
            </div>
            <div v-else class="hero-copy space-y-3">
              <h2 class="text-xl font-semibold">{{ sample?.title ?? 'Моя история' }}</h2>
              <button v-if="sample" type="button" class="setting-chip" @click="showSample()">К моей истории</button>
              <details>
                <summary>Примеры развития</summary>
                <div class="mmo-theme-picker mt-2">
                  <button v-for="scenario in LAB_SCENARIOS" :key="scenario.id" type="button" class="mmo-slot" :aria-pressed="sample?.id === scenario.id" @click="showSample(scenario.id)">{{ scenario.title }}</button>
                </div>
              </details>
            </div>
          </section>
          <CharacterChronicle v-if="sceneMode === 'history'" :key="chronicleContext.id"
            :now="now" :context="chronicleContext" embedded :sample="!!sample" @start="triggerReminder" @scene="historyPose = $event" />
          <p v-if="actionError" role="alert" class="text-sm text-red-300">{{ actionError }}</p>
          <template v-if="tab === 'today'">
            <CharacterJourney />
            <QueueStrip compact @edit="navigation.navigate('exercises', 'queue')" />
            <section class="today-metrics" aria-label="Твой прогресс">
              <button type="button" class="metric-card" data-testid="today-count" @click="navigation.navigate('progress', 'calendar')"><p>Разминок сегодня</p><strong>{{ todayDone }}</strong></button>
              <button type="button" class="metric-card" data-testid="current-streak" @click="navigation.navigate('progress', 'stats')"><p>Дней подряд</p><strong>{{ streak.current }}</strong><span>Рекорд: {{ Math.max(streak.max, progress.streak.max) }}</span></button>
            </section>
            <details v-if="settings.weight.enabled"><summary>Записать вес</summary><WeightCard compact /></details>
          </template>
        </template>
        <ExercisesPanel v-else-if="tab === 'exercises'" />
        <ProgressPanel v-else-if="tab === 'progress'" :now="now" :initial-section="section as 'calendar' | 'stats' | 'weight' | 'photos'" @section="navigation.navigate('progress', $event)" @ai="navigation.navigate('exercises', 'ai', { task: 'tune' })" @settings="navigation.navigate('settings', 'comfort')" />
        <SettingsPanel v-else />
        <LaboratoryHost v-show="laboratoryActive" :active="laboratoryActive" />
      </main>
    </div>
  </div>
</template>
