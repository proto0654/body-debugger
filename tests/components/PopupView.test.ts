import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import PopupView from '@/views/PopupView.vue'
import { REACTION_TIMING_MS } from '@shared/domain/reaction-timing'
import { POPUP_BASE_HEIGHT } from '@shared/constants/popup'
import { useRuntimeStore } from '@/stores/runtime'
import { nowMs, setLaboratoryClock } from '@shared/domain/clock'
import type { LabDriverCommand } from '@shared/domain/laboratory-playback'
import { useCharacterStore } from '@/stores/character'
import { useSessionsStore } from '@/stores/sessions'
import { useSettingsStore } from '@/stores/settings'
import type { SeverityLevel } from '@shared/types/settings'
import type { SessionPopupPayload, SessionResultPayload } from '@shared/types/events'
import { makeExercise, makeSession, makeSettings } from '../fixtures'

const soundPlayer = vi.hoisted(() => ({
  play: vi.fn(),
  playVoice: vi.fn(() => true),
  playVoiceEvent: vi.fn(() => true),
  waitForPlayback: vi.fn(async () => undefined),
  stop: vi.fn(),
  preload: vi.fn()
}))

vi.mock('@/sounds', () => ({
  useSoundPlayer: () => soundPlayer
}))

const photoEntry = {
  id: 'photo-1',
  fileName: 'photo-1.png',
  mimeType: 'image/png',
  sizeBytes: 2,
  createdAt: '2026-10-30T09:00:00.000Z',
  sessionId: 'session-1'
}

const api = {
  sessionResult: vi.fn(async (_payload: SessionResultPayload) => ({ saved: true })),
  closePopup: vi.fn(async () => undefined),
  resizePopup: vi.fn(async () => undefined),
  addPhoto: vi.fn(async () => photoEntry),
  removePhoto: vi.fn(async () => ({ removed: true, photos: [] })),
  listPhotos: vi.fn(async () => [photoEntry]),
  getCurrentPopup: vi.fn(async (): Promise<SessionPopupPayload> => ({
    sessionId: 'session-1',
    exercise: makeExercise({ id: 'neck-circles', durationSec: 30 }),
    preview: false
  }))
}

/** Resolves a chain of microtasks while fake timers are active. */
async function flushMicrotasks(): Promise<void> {
  for (let step = 0; step < 10; step += 1) await Promise.resolve()
  await nextTick()
}

function findButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text().trim() === label)
  if (!button) throw new Error(`button "${label}" not found`)
  return button
}

async function mountPopup(
  options: {
    start?: boolean
    severity?: SeverityLevel
    reduceMotion?: boolean
    extras?: boolean
    photos?: boolean
    laboratory?: boolean
    preview?: boolean
    perSide?: boolean
  } = {}
) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().hydrate(
    makeSettings({
      severity: options.severity ?? 'soft',
      reduceMotion: options.reduceMotion ?? false,
      sessionExtras: { enabled: options.extras ?? false },
      photos: { enabled: options.photos ?? false }
    })
  )
  useSessionsStore().beginSession(
    makeExercise({ id: 'neck-circles', durationSec: 30, perSide: options.perSide }),
    'session-1'
  )
  if (options.laboratory) useRuntimeStore().apply({ at: new Date().toISOString(), running: false, silent: false })
  if (options.preview) {
    api.getCurrentPopup.mockResolvedValue({
      sessionId: 'session-1',
      exercise: makeExercise({ id: 'neck-circles', durationSec: 30 }),
      preview: true,
      character: {
        packId: 'desk-hulk',
        build: 'average',
        stage: 1,
        branch: 'posture',
        condition: 0,
        emotion: 'happy'
      }
    })
  }
  const popup = mount(PopupView, { global: { plugins: [pinia] } })
  await flushMicrotasks()
  if (options.start !== false) await popup.get('[data-testid="start-exercise"]').trigger('click')
  return popup
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  api.sessionResult.mockClear()
  api.closePopup.mockClear()
  api.resizePopup.mockClear()
  api.addPhoto.mockClear()
  api.removePhoto.mockClear()
  api.listPhotos.mockClear()
  api.getCurrentPopup.mockClear()
  api.getCurrentPopup.mockResolvedValue({
    sessionId: 'session-1',
    exercise: makeExercise({ id: 'neck-circles', durationSec: 30 }),
    preview: false
  })
  soundPlayer.play.mockClear()
  soundPlayer.playVoice.mockClear()
  soundPlayer.playVoiceEvent.mockClear()
  soundPlayer.waitForPlayback.mockClear()
  soundPlayer.waitForPlayback.mockResolvedValue(undefined)
  soundPlayer.stop.mockClear()
  soundPlayer.preload.mockClear()
  Object.defineProperty(window, 'api', { configurable: true, value: api })
  vi.useFakeTimers()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  setLaboratoryClock()
  vi.useRealTimers()
})

describe('PopupView — done flow', () => {
  it('allows early closing after a durable save and cancels automatic closing', async () => {
    wrapper = await mountPopup()
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    await wrapper.get('[data-testid="close-result"]').trigger('click')
    await flushMicrotasks()
    vi.advanceTimersByTime(10000)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledOnce()
    expect(api.sessionResult).toHaveBeenCalledOnce()
  })

  it('cancels the feedback timer when its window is unmounted', async () => {
    wrapper = await mountPopup()
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    wrapper.unmount(); wrapper = null
    vi.advanceTimersByTime(10000)
    await flushMicrotasks()
    expect(api.closePopup).not.toHaveBeenCalled()
  })

  it('keeps a new form readable for the whole milestone window before fading out', async () => {
    wrapper = await mountPopup()
    useSessionsStore().hydrate([
      makeSession({ id: 'prior-1', exerciseId: 'neck-tilts' }),
      makeSession({ id: 'prior-2', exerciseId: 'neck-tilts' })
    ])
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    vi.advanceTimersByTime(REACTION_TIMING_MS.milestone - 1)
    await nextTick()
    expect(wrapper.get('[role="status"]').text()).toContain('Новая форма')
    expect(wrapper.classes()).not.toContain('popup-out-done')
    expect(api.closePopup).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(wrapper.classes()).toContain('popup-out-done')
    vi.advanceTimersByTime(REACTION_TIMING_MS.exit)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledOnce()
  })

  it('pairs the ready and active captions with the matching portrait', async () => {
    wrapper = await mountPopup({ start: false })
    const readyCaption = wrapper.get('.popup-speech').text()
    expect(useCharacterStore().emotion).toBe('neutral')
    await wrapper.get('[data-testid="start-exercise"]').trigger('click')
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(wrapper.get('.popup-speech').text()).not.toBe(readyCaption)
    expect(useCharacterStore().emotion).toBe('focused')
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(wrapper.get('[role="status"] .comic-bubble').attributes('data-tone')).toBe('cheer')
  })

  it('waits for an explicit start instead of consuming the timer on appearance', async () => {
    wrapper = await mountPopup({ severity: 'medium', start: false })
    vi.advanceTimersByTime(60_000)
    await nextTick()
    expect(wrapper.text()).toContain('00:30')
    expect(wrapper.find('[data-testid="start-exercise"]').exists()).toBe(true)
    expect(api.sessionResult).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="start-exercise"]').trigger('click')
    vi.advanceTimersByTime(29_000)
    await nextTick()
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeUndefined()
  })

  it('retains the session and offers a retry when saving fails', async () => {
    wrapper = await mountPopup()
    api.sessionResult.mockRejectedValueOnce(new Error('IPC unavailable'))
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить')
    expect(useSessionsStore().current?.id).toBe('session-1')
    expect(useSessionsStore().history).toHaveLength(0)
    expect(api.closePopup).not.toHaveBeenCalled()
    expect(soundPlayer.play).not.toHaveBeenCalledWith('done')

    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(wrapper.get('[role="status"]').text()).toContain('Разминка в зачёт')
    expect(api.sessionResult).toHaveBeenCalledTimes(2)
  })

  it('does not celebrate a rejected acknowledgement', async () => {
    wrapper = await mountPopup()
    api.sessionResult.mockResolvedValueOnce({ saved: false })
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(wrapper.find('.popup-success').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить')
    expect(useSessionsStore().current?.id).toBe('session-1')
  })

  it('lets the character line replace the short signal', async () => {
    wrapper = await mountPopup()

    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    // Nothing was completed today yet, so the first-done line is the honest one.
    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('first-done')
    expect(soundPlayer.play).not.toHaveBeenCalledWith('done')
  })

  it('switches to the regular done line when today already has a completion', async () => {
    wrapper = await mountPopup()
    useSessionsStore().hydrate([
      makeSession({
        id: 'prior-1',
        exerciseId: 'neck-tilts',
        status: 'done',
        triggeredAt: new Date().toISOString(),
        completedAt: new Date().toISOString()
      })
    ])

    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('done')
    expect(soundPlayer.play).not.toHaveBeenCalledWith('done')
  })

  it('voices the start of the timer with the active line', async () => {
    wrapper = await mountPopup({ start: false })

    await findButton(wrapper, 'Начать').trigger('click')

    expect(soundPlayer.playVoiceEvent).not.toHaveBeenCalledWith('active')
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('active')
  })

  it('speaks the failed-save line only after a rejected save', async () => {
    wrapper = await mountPopup()
    api.sessionResult.mockRejectedValueOnce(new Error('IPC unavailable'))

    expect(soundPlayer.playVoiceEvent).not.toHaveBeenCalledWith('error', expect.anything())
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('error', { variant: '01' })
    expect(soundPlayer.play).not.toHaveBeenCalledWith('error')
  })

  it('reports the result, plays the exit animation and closes the window', async () => {
    wrapper = await mountPopup()
    const done = findButton(wrapper, 'Готово')

    await done.trigger('click')
    await flushMicrotasks()

    expect(api.sessionResult).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'session-1', exerciseId: 'neck-circles', status: 'done' })
    )
    expect(useCharacterStore().emotion).toBe('happy')
    expect(wrapper.classes()).not.toContain('popup-out-done')
    vi.advanceTimersByTime(REACTION_TIMING_MS.done)
    await nextTick()
    expect(wrapper.classes()).toContain('popup-out-done')
    expect(wrapper.find('.popup-flash').exists()).toBe(true)
    expect(api.closePopup).not.toHaveBeenCalled()

    vi.advanceTimersByTime(REACTION_TIMING_MS.exit)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledTimes(1)
  })

  it('speaks the stage-up line when done unlocks a new stage', async () => {
    wrapper = await mountPopup()
    useSessionsStore().hydrate([
      makeSession({ id: 'prior-1', exerciseId: 'neck-tilts', status: 'done' }),
      makeSession({ id: 'prior-2', exerciseId: 'neck-tilts', status: 'done' })
    ])

    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('stage-up')
    expect(soundPlayer.play).not.toHaveBeenCalledWith('stage-up')
  })

  it('falls back to the plain done cue when the character has no take', async () => {
    wrapper = await mountPopup()
    soundPlayer.playVoiceEvent.mockImplementationOnce(() => false)

    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    expect(soundPlayer.play).toHaveBeenCalledWith('done')
  })

  it('ignores a second click while the first one is in flight', async () => {
    wrapper = await mountPopup()
    const done = findButton(wrapper, 'Готово')

    void done.trigger('click')
    void done.trigger('click')
    await flushMicrotasks()

    expect(api.sessionResult).toHaveBeenCalledTimes(1)
  })

  it('keeps the saved confirmation readable with reduced motion', async () => {
    wrapper = await mountPopup({ reduceMotion: true })
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    expect(api.sessionResult).toHaveBeenCalledTimes(1)
    expect(api.closePopup).not.toHaveBeenCalled()
    expect(wrapper.get('[role="status"]').text()).toContain('Разминка в зачёт')
    vi.advanceTimersByTime(REACTION_TIMING_MS.done)
    vi.advanceTimersByTime(1)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledTimes(1)
    expect(wrapper.classes()).not.toContain('popup-out-done')
    expect(wrapper.find('.popup-flash').exists()).toBe(false)
  })
})

describe('PopupView — severity gate', () => {
  it('supports a keyboard hold on hardcore and ignores repeated keydowns', async () => {
    wrapper = await mountPopup({ severity: 'hardcore' })
    vi.advanceTimersByTime(29_000)
    await nextTick()
    const done = findButton(wrapper, 'Готово')
    await done.trigger('keydown', { key: ' ', code: 'Space', repeat: false })
    vi.advanceTimersByTime(1000)
    await done.trigger('keydown', { key: ' ', code: 'Space', repeat: true })
    vi.advanceTimersByTime(500)
    await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledTimes(1)
  })

  it('keeps «Готово» locked on medium until 80% of the timer', async () => {
    wrapper = await mountPopup({ severity: 'medium' })
    const done = findButton(wrapper, 'Готово')
    expect(done.attributes('disabled')).toBeDefined()

    vi.advanceTimersByTime(29_000)
    await nextTick()

    expect(done.attributes('disabled')).toBeUndefined()
  })

  it('unlocks «Готово» immediately on soft', async () => {
    wrapper = await mountPopup({ severity: 'soft' })
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeUndefined()
  })
})

describe('PopupView — staged timer', () => {
  it('shows the full plan before starting and automatically runs both sides', async () => {
    wrapper = await mountPopup({ start: false, perSide: true, severity: 'medium' })
    expect(wrapper.text()).toContain('30 с на сторону')
    expect(wrapper.text()).toContain('Всего 1:10 с подготовкой')
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Начните с любой стороны')
    expect(wrapper.findAll('.popup-cast-track')).toHaveLength(2)
    vi.advanceTimersByTime(60000)
    await nextTick()
    expect(wrapper.get('.popup-cast-time').text()).toBe('00:30')

    await findButton(wrapper, 'Начать').trigger('click')
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Приготовьтесь')
    expect(wrapper.get('.popup-cast-time').text()).toBe('5')
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Первая сторона · 1 из 2')
    expect(wrapper.get('.popup-cast-time').text()).toBe('00:30')
    vi.advanceTimersByTime(30000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Смените сторону')
    expect(wrapper.findAll('.popup-cast-track .popup-cast-fill').map(node => node.attributes('style'))).toEqual(['width: 100%;', 'width: 0%;'])
    expect(soundPlayer.play).toHaveBeenCalledExactlyOnceWith('alert')
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeDefined()
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Вторая сторона · 2 из 2')
    vi.advanceTimersByTime(23750)
    await nextTick()
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeDefined()
    vi.advanceTimersByTime(250)
    await nextTick()
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeUndefined()
    vi.advanceTimersByTime(6000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Обе стороны завершены')
    expect(wrapper.get('.popup-cast-time').text()).toBe('00:00')
    expect(soundPlayer.play.mock.calls.filter(([cue]) => cue === 'alert')).toHaveLength(2)
    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledExactlyOnceWith('active')
    expect(api.sessionResult).not.toHaveBeenCalled()
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ durationSec: 30 }))
  })

  it('does not replay missed transition signals after a clock jump and stays frozen on lab time', async () => {
    wrapper = await mountPopup({ perSide: true, laboratory: true, severity: 'medium' })
    const at = nowMs()
    vi.advanceTimersByTime(10000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Приготовьтесь')
    setLaboratoryClock({ at: new Date(at + 71000).toISOString(), running: false, silent: false })
    vi.advanceTimersByTime(250)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Обе стороны завершены')
    expect(soundPlayer.play).toHaveBeenCalledExactlyOnceWith('alert')
    expect(soundPlayer.playVoiceEvent).not.toHaveBeenCalledWith('active')
    vi.advanceTimersByTime(10000)
    expect(soundPlayer.play).toHaveBeenCalledOnce()
    expect(api.sessionResult).not.toHaveBeenCalled()
  })

  it('stops signals on unmount during the side transition', async () => {
    wrapper = await mountPopup({ perSide: true })
    vi.advanceTimersByTime(35000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Смените сторону')
    wrapper.unmount()
    wrapper = null
    soundPlayer.play.mockClear()
    vi.advanceTimersByTime(60000)
    expect(soundPlayer.play).not.toHaveBeenCalled()
    expect(api.sessionResult).not.toHaveBeenCalled()
  })

  it('does not replay first-side narration or switching cues when seeking into the second side', async () => {
    wrapper = await mountPopup({ perSide: true, laboratory: true })
    setLaboratoryClock({ at: new Date(nowMs() + 50000).toISOString(), running: false, silent: false })
    vi.advanceTimersByTime(250)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Вторая сторона · 2 из 2')
    expect(soundPlayer.playVoiceEvent).not.toHaveBeenCalledWith('active')
    expect(soundPlayer.play).not.toHaveBeenCalled()
  })

  it('keeps the working stage frozen while laboratory time is paused', async () => {
    wrapper = await mountPopup({ perSide: true, laboratory: true, severity: 'medium' })
    const at = nowMs()
    setLaboratoryClock({ at: new Date(at + 15000).toISOString(), running: false, silent: false })
    vi.advanceTimersByTime(250)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Первая сторона · 1 из 2')
    expect(wrapper.get('.popup-cast-time').text()).toBe('00:20')
    vi.advanceTimersByTime(60000)
    await nextTick()
    expect(wrapper.get('.popup-cast-time').text()).toBe('00:20')
    expect(findButton(wrapper, 'Готово').attributes('disabled')).toBeDefined()
    expect(soundPlayer.play).not.toHaveBeenCalled()
    setLaboratoryClock({ at: new Date(at + 15000).toISOString(), running: true, silent: false })
    vi.advanceTimersByTime(20000)
    await nextTick()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Смените сторону')
    expect(soundPlayer.play).toHaveBeenCalledExactlyOnceWith('alert')
  })

  it('retains the final stage and dose after a failed save and retries once', async () => {
    wrapper = await mountPopup({ perSide: true, severity: 'medium' })
    vi.advanceTimersByTime(70000)
    await nextTick()
    api.sessionResult.mockRejectedValueOnce(new Error('IPC unavailable'))
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(wrapper.get('.popup-timer-phase').text()).toBe('Обе стороны завершены')
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить')
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(api.sessionResult.mock.calls.map(([payload]) => payload.durationSec)).toEqual([30, 30])
    expect(soundPlayer.play.mock.calls.filter(([cue]) => cue === 'alert')).toHaveLength(2)
  })
})

describe('PopupView — skip flow', () => {
  it('keeps snooze readable for the whole quiet window with reduced motion', async () => {
    wrapper = await mountPopup({ reduceMotion: true })
    await findButton(wrapper, 'Отложить на 5 мин').trigger('click')
    await flushMicrotasks()
    expect(wrapper.get('[role="status"]').text()).toContain('через пять минут')
    vi.advanceTimersByTime(REACTION_TIMING_MS.quiet - 1)
    await flushMicrotasks()
    expect(api.closePopup).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledOnce()
  })
  it('records a skip, keeps its calm reaction readable and fades out quietly', async () => {
    wrapper = await mountPopup()
    await findButton(wrapper, 'Пропустить').trigger('click')
    await flushMicrotasks()

    expect(api.sessionResult).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'skipped' })
    )
    expect(useCharacterStore().emotion).toBe('neutral')
    expect(wrapper.classes()).not.toContain('popup-out-quiet')
    expect(wrapper.get('[role="status"]').text()).toContain('Разминка пропущена')
    vi.advanceTimersByTime(REACTION_TIMING_MS.quiet)
    await nextTick()
    expect(wrapper.classes()).toContain('popup-out-quiet')
    expect(wrapper.find('.popup-flash').exists()).toBe(false)

    vi.advanceTimersByTime(REACTION_TIMING_MS.exit)
    await flushMicrotasks()
    expect(api.closePopup).toHaveBeenCalledTimes(1)
  })
})

describe('PopupView — no session details', () => {
  it('never shows the old details block, even when the legacy setting is on', async () => {
    wrapper = await mountPopup({ extras: true, photos: true })
    expect(wrapper.find('[data-testid="extras"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="extras-toggle"]').exists()).toBe(false)
    expect(api.resizePopup).toHaveBeenCalledWith(POPUP_BASE_HEIGHT)
  })

  it('submits a done result without reps, feeling, weight or photos', async () => {
    wrapper = await mountPopup({ extras: true, photos: true })
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()

    const payload = api.sessionResult.mock.calls[0]?.[0]
    expect(payload).toMatchObject({ status: 'done', sessionId: 'session-1' })
    expect(payload?.reps).toBeUndefined()
    expect(payload?.feeling).toBeUndefined()
    expect(payload?.weightKg).toBeUndefined()
    expect(payload?.photoIds).toBeUndefined()
  })
})


describe('PopupView — isolated semantic driver', () => {
  let dispatch: (command: LabDriverCommand) => void
  const acknowledge = vi.fn(async () => undefined)
  const unsubscribe = vi.fn()
  beforeEach(() => {
    acknowledge.mockClear(); unsubscribe.mockClear()
    Object.defineProperty(window, 'api', { configurable: true, value: { ...api,
      labDriverAck: acknowledge,
      onLabDriver: (listener: typeof dispatch) => { dispatch = listener; return unsubscribe },
      onLabChanged: () => () => undefined
    } })
  })
  const action = (sequence: number, value: LabDriverCommand['action']) => dispatch({ generation: 9, sessionId: 'session-1', sequence, action: value })
  it('acknowledges completed feedback before asking main to close the saved popup', async () => {
    wrapper = await mountPopup({ laboratory: true })
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(acknowledge).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'feedback-complete' }))
    await wrapper.get('[data-testid="close-result"]').trigger('click')
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith({ sessionId: 'session-1', kind: 'feedback-complete' })
    expect(api.closePopup).toHaveBeenCalledOnce()
  })
  it('waits for readiness, highlights controls, and unlocks done for arcade without a lab clock', async () => {
    wrapper = await mountPopup({ start: false, severity: 'medium', laboratory: true })
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith({ kind: 'ready', sessionId: 'session-1' })
    action(1, 'highlight-start'); await nextTick()
    expect(wrapper.get('[data-testid="start-exercise"]').attributes('data-lab-highlight')).toBe('true')
    action(2, 'start'); await flushMicrotasks()
    expect(wrapper.find('[data-testid="start-exercise"]').exists()).toBe(false)
    action(3, 'done'); await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledOnce()
  })
  it('acks ready only after the entry line and applied only after active finishes', async () => {
    let release!: () => void
    soundPlayer.waitForPlayback.mockImplementation(
      () => new Promise<undefined>((resolve) => { release = () => resolve(undefined) })
    )
    wrapper = await mountPopup({ start: false, laboratory: true })
    await flushMicrotasks()
    expect(acknowledge).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'ready' }))
    release()
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith({ kind: 'ready', sessionId: 'session-1' })
    action(1, 'start'); await flushMicrotasks()
    expect(soundPlayer.playVoiceEvent).toHaveBeenCalledWith('active')
    expect(acknowledge).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'applied' }))
    release()
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'applied', sessionId: 'session-1', action: 'start'
    }))
  })
  it('subscribes to the driver for chronicle preview without a laboratory clock', async () => {
    wrapper = await mountPopup({ start: false, preview: true, perSide: true })
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith({ kind: 'ready', sessionId: 'session-1' })
    action(1, 'start'); await flushMicrotasks()
    action(2, 'done'); await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledOnce()
  })
  it('locks controls during chronicle arcade and aborts on a shell click', async () => {
    wrapper = await mountPopup({ start: false, preview: true })
    await flushMicrotasks()
    expect(wrapper.find('[data-arcade-locked="true"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="start-exercise"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-arcade-locked="true"]').trigger('click')
    await flushMicrotasks()
    expect(soundPlayer.stop).toHaveBeenCalled()
    expect(acknowledge).toHaveBeenCalledWith({ sessionId: 'session-1', kind: 'manual' })
  })
  it('shows an error before any success and retries the same session through the ordinary submit path', async () => {
    wrapper = await mountPopup({ start: false, severity: 'medium', laboratory: true })
    await flushMicrotasks()
    action(1, 'start')
    setLaboratoryClock({ at: new Date(nowMs() + 30000).toISOString(), running: false, silent: false })
    api.sessionResult.mockResolvedValueOnce({ saved: false })
    action(2, 'done'); await flushMicrotasks()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить')
    expect(wrapper.find('.popup-success').exists()).toBe(false)
    expect(acknowledge).toHaveBeenCalledWith(expect.objectContaining({ kind: 'failed', sequence: 2 }))
    action(3, 'done'); await flushMicrotasks()
    expect(api.sessionResult.mock.calls.slice(-2).map(([payload]) => payload.sessionId)).toEqual(['session-1', 'session-1'])
    expect(wrapper.find('.popup-success').exists()).toBe(true)
    dispatch({ generation: 8, sessionId: 'session-1', sequence: 99, action: 'done' })
    await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledTimes(2)
  })
  it('cancels an incomplete real-time Hardcore hold and requires a fresh full hold', async () => {
    wrapper = await mountPopup({ start: false, severity: 'hardcore', laboratory: true, perSide: true })
    await flushMicrotasks()
    action(1, 'start')
    setLaboratoryClock({ at: new Date(nowMs() + 30000).toISOString(), running: false, silent: false })
    vi.advanceTimersByTime(250); await nextTick()
    action(2, 'hold')
    vi.advanceTimersByTime(750)
    action(3, 'cancel')
    vi.advanceTimersByTime(3000); await flushMicrotasks()
    expect(api.sessionResult).not.toHaveBeenCalled()
    action(4, 'hold')
    vi.advanceTimersByTime(1499); await flushMicrotasks()
    expect(api.sessionResult).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1); await flushMicrotasks()
    expect(api.sessionResult).toHaveBeenCalledOnce()
  })
  it('does not subscribe to the driver outside laboratory and preview', async () => {
    const spy = vi.fn()
    Object.defineProperty(window, 'api', { configurable: true, value: { ...api, onLabDriver: spy } })
    wrapper = await mountPopup({ start: false })
    await flushMicrotasks()
    expect(spy).not.toHaveBeenCalled()
  })
  it('waits for the voice line before feedback-complete on automatic close', async () => {
    let endVoice!: () => void
    soundPlayer.waitForPlayback.mockImplementation(() => new Promise<undefined>((resolve) => { endVoice = () => resolve(undefined) }))
    wrapper = await mountPopup({ laboratory: true })
    await findButton(wrapper, 'Готово').trigger('click')
    await flushMicrotasks()
    expect(acknowledge).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'feedback-complete' }))
    vi.advanceTimersByTime(REACTION_TIMING_MS.done + REACTION_TIMING_MS.exit + 1000)
    await flushMicrotasks()
    expect(acknowledge).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'feedback-complete' }))
    endVoice()
    await flushMicrotasks()
    vi.advanceTimersByTime(REACTION_TIMING_MS.done + REACTION_TIMING_MS.exit)
    await flushMicrotasks()
    expect(acknowledge).toHaveBeenCalledWith({ sessionId: 'session-1', kind: 'feedback-complete' })
  })
})
