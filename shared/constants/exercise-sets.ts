import type { ExerciseV2Resolved, Method, Zone } from '../types/exercise-v2'
import type { ExerciseBuildSettings } from '../types/settings'

interface ExerciseSet {
  id: string
  title: string
  description: string
  method?: Method
  zone?: Zone
  equipment?: string
  exercises?: readonly string[]
}

export const EXERCISE_SETS: readonly ExerciseSet[] = [
  {
    id: 'neck-shoulders', title: 'Шея и плечи', description: 'Мягкие движения для шеи и плеч.',
    exercises: ['neck-circles', 'neck-tilts', 'chin-tucks', 'shoulder-rolls', 'seated-shoulder-blade-slide']
  },
  {
    id: 'upper-back', title: 'Лопатки и верх спины', description: 'Движения для лопаток и грудного отдела.',
    exercises: ['wall-slides', 'blade-squeeze', 'doorway-chest-stretch', 'band-pull-apart', 'dumbbell-rows', 'seated-shoulder-blade-slide', 'seated-thoracic-extension']
  },
  {
    id: 'hands', title: 'Кисти и предплечья', description: 'Перерывы после работы с клавиатурой и мышью.',
    exercises: ['wrist-circles', 'wrist-stretch', 'finger-spread', 'forearm-turns', 'finger-glides']
  },
  {
    id: 'after-sitting', title: 'Таз и ноги после сидения', description: 'Чаще задействует тазобедренные суставы и ноги.',
    exercises: ['hip-circles', 'hip-flexor-stretch', 'hamstring-stretch', 'quad-stretch', 'calf-raises', 'seated-heel-toes', 'standing-side-taps']
  },
  { id: 'loosen_up', title: 'Похрустим', description: 'Мягкая разминка после сидения: двигайтесь без боли, не стремясь вызвать хруст.', method: 'loosen_up' },
  { id: 'mobility', title: 'Подвижность и растяжка', description: 'Чаще предлагает упражнения на подвижность.', method: 'mobility' },
  { id: 'strength', title: 'Сила', description: 'Чаще предлагает силовые упражнения.', method: 'strength' },
  { id: 'cardio', title: 'Кардио', description: 'Добавляет больше динамичных перерывов.', method: 'cardio' },
  { id: 'balance', title: 'Баланс и координация', description: 'Чаще предлагает движения на равновесие.', method: 'balance' },
  { id: 'striking', title: 'Ударка', description: 'Спортивные упражнения с боксёрской грушей.', method: 'striking' },
  { id: 'upper', title: 'Верх тела', description: 'Акцент на руках, плечах и верхе спины.', zone: 'upper' },
  { id: 'core', title: 'Корпус', description: 'Акцент на движениях корпуса.', zone: 'core' },
  { id: 'lower', title: 'Низ тела', description: 'Акцент на ногах и тазе.', zone: 'lower' },
  { id: 'full', title: 'Всё тело', description: 'Чаще предлагает движения на всё тело.', zone: 'full' },
  { id: 'band', title: 'С резинкой', description: 'Чаще использует резинку из инвентаря.', equipment: 'resistance-band' },
  { id: 'dumbbells', title: 'С гантелями', description: 'Чаще использует доступные гантели.', equipment: 'dumbbells' },
  { id: 'loaded-bag', title: 'С силовым мешком', description: 'Акцент на упражнениях с силовым мешком.', equipment: 'bag-50' }
]

export function exerciseSet(id: string | null | undefined): ExerciseSet | undefined {
  return EXERCISE_SETS.find(set => set.id === id)
}

export function normalizeExerciseBuild(value?: Partial<ExerciseBuildSettings>): ExerciseBuildSettings {
  const primary = exerciseSet(value?.primary)?.id ?? null
  const accent = primary && value?.accent !== primary ? exerciseSet(value?.accent)?.id ?? null : null
  return { primary, accent }
}

export function matchesExerciseSet(set: ExerciseSet, exercise: ExerciseV2Resolved): boolean {
  if (set.exercises) return set.exercises.includes(exercise.modificationOf ?? exercise.id)
  if (set.equipment) return exercise.equipment?.includes(set.equipment) ?? false
  if (set.method) return exercise.method === set.method
  return exercise.dominantZone === set.zone
}
