import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import DashboardView from '@/views/DashboardView.vue'
import { useSettingsStore } from '@/stores/settings'
import { useSessionsStore } from '@/stores/sessions'
import { useCharacterStore } from '@/stores/character'
import { useProgressStore } from '@/stores/progress'
import { makeSession, makeSettings } from '../fixtures'
import { REACTION_TIMING_MS } from '@shared/domain/reaction-timing'
import type { DataSnapshot } from '@shared/types/persistence'
import type { AppSettings } from '@shared/types/settings'
import { useDashboardNavigation } from '@/stores/dashboard-navigation'
import { EXERCISE_CATALOG } from '@shared/constants/exercises'
import type { Session } from '@shared/types/session'

const progress = {
  streak: { current: 3, max: 5 },
  characterStage: 2 as const,
  characterBranch: 'posture' as const,
  characterBuild: 'average' as const,
  exerciseLevels: {},
  focus: { primary: null, accents: [] }
}

function snapshot(settings: AppSettings): DataSnapshot {
  return { settings, progress, sessions: [], weights: [] }
}

const saveSettings = vi.fn(async (settings: AppSettings) => snapshot(settings))
const openPopup = vi.fn(async () => undefined)
const listPhotos = vi.fn(async () => [])
const listCustomExercises = vi.fn(async () => [])

function mountDashboard(history: Session[] = []): VueWrapper {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().hydrate(makeSettings())
  useSessionsStore().hydrate(history)
  return mount(DashboardView, { global: { plugins: [pinia] } })
}

async function clickIn(wrapper: VueWrapper, testId: string, label: string): Promise<void> {
  if (!wrapper.find(`[data-testid="${testId}"]`).exists()) {
    const nav = useDashboardNavigation()
    if (testId === 'inventory-controls') nav.navigate('exercises', 'profile')
    else nav.navigate('settings', 'comfort')
    await nextTick()
  }
  const controls = wrapper.get(`[data-testid="${testId}"]`)
  const button = controls
    .findAll('button')
    .find((candidate) => candidate.text().trim() === label)
  if (!button) throw new Error(`button "${label}" not found in ${testId}`)
  await button.trigger('click')
  for (let step = 0; step < 10; step += 1) await Promise.resolve()
  await nextTick()
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  saveSettings.mockClear()
  openPopup.mockClear()
  listPhotos.mockClear()
  listCustomExercises.mockClear()
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      saveSettings,
      openPopup,
      previewNextExercise: async () => ({ exercise: EXERCISE_CATALOG[0], token: 'test-recommendation' }),
      startExercise: async () => ({ status: 'started' }),
      listPhotos,
      listCustomExercises,
      getLaunchAtLogin: async () => ({ supported: true, enabled: false, willLaunch: false }),
      setLaunchAtLogin: async (enabled: boolean) => ({ supported: true, enabled, willLaunch: enabled })
    }
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  window.location.hash = ''
})

describe('DashboardView — optional layers', () => {
  it('opens identity and build beside the main character scene', async () => {
    wrapper = mountDashboard()
    expect(wrapper.get('nav[aria-label="Разделы приложения"]').findAll('button').map(button => button.text()))
      .toEqual(['Сегодня', 'Упражнения', 'Персонаж', 'Прогресс'])
    await wrapper.findAll('button').find(button => button.text() === 'Персонаж')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Примерочная')!.trigger('click')
    expect(wrapper.findAll('[data-character-pack]')).toHaveLength(10)
    expect(wrapper.findAll('[data-build]')).toHaveLength(3)
    await wrapper.findAll('button').find(button => button.text() === 'Путь героя')!.trigger('click')
    expect(wrapper.find('[data-testid="character-journey"] .journey-stages').exists()).toBe(true)
  })

  it('keeps the real-history chronicle free of manual state overrides', async () => {
    wrapper = mountDashboard([makeSession({ exerciseId: 'neck-tilts' })])
    await wrapper.findAll('button').find(button => button.text() === 'Персонаж')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Хроника')!.trigger('click')
    expect(wrapper.find('[data-testid="manual-character-controls"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="chronicle"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="chronicle-transport"]').exists()).toBe(true)
  })

  it('previews a named sample on the current scene and returns without adding sessions', async () => {
    wrapper = mountDashboard()
    await wrapper.findAll('button').find(button => button.text() === 'Персонаж')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Хроника')!.trigger('click')
    const portrait = wrapper.get('[data-testid="character-scene"]').element
    await wrapper.findAll('button').find(button => button.text() === 'От новичка до пика')!.trigger('click')
    expect(wrapper.get('[data-testid="chronicle-transport"]').text()).toContain('От новичка до пика')
    const slider = wrapper.get<HTMLInputElement>('input[aria-label="Позиция в истории"]')
    await slider.setValue(slider.attributes('max')!)
    expect(wrapper.get('[data-testid="character-scene"]').element).toBe(portrait)
    expect(wrapper.get('[data-testid="character-scene"]').text()).toContain('Форма 6 / 6')
    expect(useSessionsStore().history).toHaveLength(0)
    await wrapper.findAll('button').find(button => button.text() === 'К моей истории')!.trigger('click')
    expect(wrapper.get('[data-testid="character-scene"]').text()).toContain('Форма 1 / 6')
    expect(wrapper.find('[data-testid="chronicle-transport"]').exists()).toBe(false)
  })

  it('opens the laboratory host tab', async () => {
    wrapper = mountDashboard()
    useDashboardNavigation().navigate('settings', 'laboratory')
    await nextTick()
    expect(wrapper.find('[data-testid="laboratory-host"]').exists()).toBe(true)
  })

  it.each(['calendar', 'stats'])('maps the old %s deep link into progress', tab => {
    window.location.hash = `#/dashboard?tab=${tab}`
    wrapper = mountDashboard()
    expect(wrapper.get('nav[aria-label="Разделы приложения"] [aria-current="page"]').text()).toBe('Прогресс')
    expect(wrapper.find(`[data-testid="${tab === 'calendar' ? 'calendar-heatmap' : 'stats-panel'}"]`).exists()).toBe(true)
  })
  it('shows accumulated neglect and restores the earned form after five saved completions', async () => {
    vi.useFakeTimers()
    const skips = Array.from({ length: 10 }, () => makeSession({ exerciseId: 'neck-tilts', status: 'missed' }))
    wrapper = mountDashboard(skips)
    useProgressStore().hydrate({ ...progress, characterStage: 5, characterBranch: 'power', characterBuild: 'stocky' })
    await nextTick()
    const scene = wrapper.get('[data-testid="character-scene"]')
    expect(scene.get('img').attributes('src')).toMatch(/neglect-3-stocky/)
    useSessionsStore().hydrate([...skips, makeSession({ exerciseId: 'neck-tilts' })])
    await nextTick()
    vi.advanceTimersByTime(REACTION_TIMING_MS.milestone)
    await nextTick()
    expect(scene.get('img').attributes('src')).toMatch(/neglect-2-stocky/)
    useSessionsStore().hydrate([...skips, ...Array.from({ length: 5 }, () => makeSession({ exerciseId: 'neck-tilts' }))])
    await nextTick()
    vi.advanceTimersByTime(REACTION_TIMING_MS.milestone)
    await nextTick()
    expect(scene.get('img').attributes('src')).toMatch(/pose-power-stocky/)
    expect(wrapper.find('[data-testid="character-condition"]').exists()).toBe(false)
    expect(useProgressStore().characterStage).toBe(5)
  })

  it('shows the proud portrait when a new day extends an existing streak', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 30, 12))
    const prior = Array.from({ length: 6 }, (_, index) => makeSession({
      exerciseId: 'neck-tilts', completedAt: new Date(2026, 9, 29 - index, 12).toISOString()
    }))
    wrapper = mountDashboard(prior)
    useSessionsStore().hydrate([...prior, makeSession({ exerciseId: 'neck-tilts', completedAt: new Date().toISOString() })])
    await nextTick()
    expect(wrapper.get('[data-testid="character-scene"] img').attributes('src')).toMatch(/emotion-proud-average/)
    expect(wrapper.get('.hero-speech').attributes('data-tone')).toBe('milestone')
  })

  it('shows a large emotional portrait and a comic caption on completion, then restores the body', async () => {
    vi.useFakeTimers()
    wrapper = mountDashboard()
    const scene = wrapper.get('[data-testid="character-scene"]')
    expect(scene.get('img').attributes('src')).toMatch(/stage-0-average/)
    useSessionsStore().hydrate([makeSession({ exerciseId: 'neck-tilts', completedAt: new Date().toISOString() })])
    await nextTick()
    expect(scene.get('img').attributes('src')).toMatch(/emotion-happy-average/)
    expect(wrapper.get('.hero-speech > span').text()).toBe(useCharacterStore().reaction.caption)
    expect(wrapper.get('.hero-speech').attributes('data-tone')).toBe('cheer')
    vi.advanceTimersByTime(REACTION_TIMING_MS.milestone)
    await nextTick()
    expect(scene.get('img').attributes('src')).toMatch(/stage-0-average/)
    expect(wrapper.get('.hero-speech').attributes('data-tone')).toBe('calm')
  })

  it('keeps a skipped session calm without switching to a punitive portrait', async () => {
    wrapper = mountDashboard()
    useSessionsStore().hydrate([makeSession({ exerciseId: 'neck-tilts', status: 'skipped' })])
    await nextTick()
    expect(useCharacterStore().emotion).toBe('neutral')
    expect(wrapper.get('.hero-speech').attributes('data-tone')).toBe('calm')
    expect(wrapper.get('[data-testid="character-scene"] img').attributes('src')).toMatch(/stage-0-average/)
  })

  it('shows character evolution alongside today’s exercise without technical panels', () => {
    wrapper = mountDashboard()
    expect(wrapper.find('[data-testid="today-hero"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="character-journey"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Размяться сейчас')
    expect(wrapper.find('[data-testid="inventory-controls"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('JSON')
  })

  it('shows the cumulative number of completed exercises across character stage changes', async () => {
    const sessions = Array.from({ length: 7 }, () => makeSession({ exerciseId: 'neck-tilts' }))
    wrapper = mountDashboard(sessions)
    useDashboardNavigation().navigate('character', 'development')
    await nextTick()
    expect(wrapper.get('[data-testid="character-journey"]').text()).toContain('Выполнено всего: 7')
    expect(wrapper.get('[data-testid="character-journey"]').text()).toContain('следующая форма на 8')
    useSessionsStore().hydrate([...sessions, makeSession({ exerciseId: 'neck-tilts' })])
    await nextTick()
    expect(wrapper.get('[data-testid="character-journey"]').text()).toContain('Выполнено всего: 8')
    expect(wrapper.get('[data-testid="character-journey"]').text()).toContain('следующая форма на 20')
  })

  it('refreshes day counts and streak after midnight without a new session', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 30, 23, 59, 50))
    wrapper = mountDashboard()
    useSessionsStore().hydrate([makeSession({ exerciseId: 'neck-tilts', completedAt: new Date(2026, 9, 30, 12).toISOString() })])
    await nextTick()
    expect(wrapper.get('[data-testid="today-count"] strong').text()).toBe('1')
    vi.advanceTimersByTime(30_000)
    await nextTick()
    expect(wrapper.get('[data-testid="today-count"] strong').text()).toBe('0')
    vi.advanceTimersByTime(86_400_000)
    await nextTick()
    expect(wrapper.get('[data-testid="current-streak"] strong').text()).toBe('0')
  })

  it('turns sounds on and reveals the volume slider', async () => {
    wrapper = mountDashboard()
    expect(wrapper.find('[data-testid="sound-volume"]').exists()).toBe(false)

    await clickIn(wrapper, 'sound-controls', 'Вкл')

    expect(saveSettings.mock.calls[0][0].sound.enabled).toBe(true)
    expect(wrapper.find('[data-testid="sound-volume"]').exists()).toBe(true)
  })

  it('turns the inventory on and shows the equipment chips', async () => {
    wrapper = mountDashboard()
    useDashboardNavigation().navigate('exercises', 'profile')
    await nextTick()
    const inventory = wrapper.get('[data-testid="inventory-controls"]')
    await inventory.findAll('input[type="checkbox"]').find(input => input.element.parentElement?.textContent?.includes('Учитывать инвентарь'))!.setValue(true)
    expect(saveSettings).not.toHaveBeenCalled()
    expect(inventory.text()).toContain('Мешок 50 кг')
  })

  it('switches the theme', async () => {
    wrapper = mountDashboard()

    await clickIn(wrapper, 'theme-controls', 'Полночь')

    expect(saveSettings.mock.calls[0][0].themeId).toBe('night')
  })

  it('turns photos on and renders the gallery card', async () => {
    wrapper = mountDashboard()
    useDashboardNavigation().navigate('progress')
    await nextTick()
    await wrapper.findAll('button').find(button => button.text() === 'Подключить фотографии')!.trigger('click')
    for (let step = 0; step < 10; step += 1) await Promise.resolve()
    await nextTick()

    expect(saveSettings.mock.calls[0][0].photos.enabled).toBe(true)
    expect(listPhotos).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="photo-gallery"]').text()).toContain('Фото пока нет')
  })

  it('keeps JSON import with the exercise catalog', async () => {
    wrapper = mountDashboard()
    useDashboardNavigation().navigate('exercises', 'import')
    await nextTick()
    expect(wrapper.find('[data-testid="ai-panel"]').exists()).toBe(false)
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="ai-panel"]').exists()).toBe(true)
    expect(saveSettings.mock.calls.at(-1)![0].ai.enabled).toBe(true)
  })

  it('renders the calendar heatmap and the stats panel', async () => {
    wrapper = mountDashboard()
    const nav = wrapper.findAll('nav button')

    await nav.find((button) => button.text() === 'Прогресс')!.trigger('click')
    expect(wrapper.find('[data-testid="calendar-heatmap"]').exists()).toBe(true)

    await wrapper.findAll('nav button').find((button) => button.text() === 'Статистика')!.trigger('click')
    expect(wrapper.find('[data-testid="stats-panel"]').exists()).toBe(true)
  })

  it('opens the preferences tab', async () => {
    wrapper = mountDashboard()
    await wrapper.get('.dashboard-settings-link').trigger('click')

    expect(wrapper.find('[data-testid="preferences-panel"]').exists()).toBe(true)
  })

  it('opens the tab requested in the hash', () => {
    window.location.hash = '#/dashboard?tab=settings'
    wrapper = mountDashboard()

    expect(wrapper.find('[data-testid="preferences-panel"]').exists()).toBe(true)
  })
})
