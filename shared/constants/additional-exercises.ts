import type { Exercise } from '../types/exercise'
import type { ExerciseContext, Limitation, Method, Zone } from '../types/exercise-v2'

const seated: ExerciseContext = { posture: 'seated', quiet: true, noSweat: true }
const standing: ExerciseContext = { posture: 'standing', quiet: true, noSweat: true }
const training: ExerciseContext = { posture: 'standing', quiet: true, noSweat: false }
const bagPractice: ExerciseContext = { posture: 'standing', quiet: false, noSweat: false }

interface Movement {
  id: string
  title: string
  description: string
  method: Method
  zone: Zone
  context: ExerciseContext
  avoidIf: Limitation[]
  equipment?: string
  difficulty?: 1 | 2 | 3
  perSide?: boolean
}

const movements: Movement[] = [
  {
    id: 'loosen-reach-up', title: 'Потягивание вверх',
    description: 'Сядьте устойчиво или встаньте. Поднимите руки до комфортной высоты, мягко потянитесь вверх и опустите. Не задерживайте дыхание.',
    method: 'loosen_up', zone: 'upper', context: seated, avoidIf: ['shoulder']
  },
  {
    id: 'loosen-shoulder-rolls', title: 'Плавные круги плечами',
    description: 'Опустите руки. Медленно поднимите плечи, отведите назад и опустите. Через несколько повторов смените направление.',
    method: 'loosen_up', zone: 'upper', context: seated, avoidIf: ['shoulder', 'neck']
  },
  {
    id: 'loosen-seated-cat-cow', title: 'Мягкий прогиб сидя',
    description: 'Положите ладони на бёдра. Плавно приподнимите грудь, затем слегка округлите спину. Двигайтесь в удобной амплитуде.',
    method: 'loosen_up', zone: 'core', context: seated, avoidIf: ['lower_back']
  },
  {
    id: 'loosen-seated-turn', title: 'Повороты корпуса сидя',
    description: 'Сядьте устойчиво, стопы на полу. Плавно поверните грудную клетку в сторону, вернитесь в центр и смените сторону. Не тяните себя руками.',
    method: 'loosen_up', zone: 'core', context: seated, avoidIf: ['lower_back']
  },
  {
    id: 'loosen-seated-toe-reach', title: 'Наклон к носку сидя',
    description: 'Сядьте на устойчивый стул, выставьте одну ногу пяткой на пол. С прямой спиной слегка наклонитесь от таза к носку до мягкого натяжения, затем смените ногу. Доставать носок не обязательно.',
    method: 'loosen_up', zone: 'lower', context: seated, avoidIf: ['lower_back', 'knee'], perSide: true
  },
  {
    id: 'loosen-ankle-circles', title: 'Круги стопой сидя',
    description: 'Сидя на устойчивом стуле, слегка приподнимите стопу и медленно покрутите ею в обе стороны. Поменяйте ногу.',
    method: 'loosen_up', zone: 'lower', context: seated, avoidIf: ['ankle'], perSide: true
  },
  {
    id: 'loosen-standing-side-stretch', title: 'Потягивание вбок',
    description: 'Встаньте устойчиво, поднимите одну руку до комфортной высоты и мягко потянитесь в противоположную сторону. Вернитесь и смените руку.',
    method: 'loosen_up', zone: 'full', context: standing, avoidIf: ['shoulder', 'lower_back'], perSide: true
  },
  {
    id: 'seated-shoulder-blade-slide', title: 'Скольжение лопаток сидя',
    description: 'Опустите руки. Мягко потяните лопатки вниз, затем отпустите. Сохраняйте свободное дыхание.',
    method: 'mobility', zone: 'upper', context: seated, avoidIf: ['shoulder', 'neck']
  },
  {
    id: 'seated-thoracic-extension', title: 'Раскрытие груди сидя',
    description: 'Сидя на стуле, слегка поднимите грудную клетку. Вернитесь в нейтральное положение, сохраняя шею расслабленной.',
    method: 'mobility', zone: 'core', context: seated, avoidIf: ['lower_back']
  },
  {
    id: 'forearm-turns', title: 'Повороты предплечий',
    description: 'Прижмите локти к бокам. Плавно поворачивайте ладони вверх и вниз в удобном диапазоне.',
    method: 'mobility', zone: 'upper', context: seated, avoidIf: ['wrist']
  },
  {
    id: 'finger-glides', title: 'Сгибание пальцев по фалангам',
    description: 'Начните с раскрытой ладони. Мягко согните пальцы в крючок, распрямите и повторите без усилия.',
    method: 'mobility', zone: 'upper', context: seated, avoidIf: ['wrist']
  },
  {
    id: 'seated-heel-toes', title: 'Носки и пятки сидя',
    description: 'Поставьте стопы на пол. Поднимите носки, опустите их, затем поднимите пятки. Чередуйте в спокойном темпе.',
    method: 'mobility', zone: 'lower', context: seated, avoidIf: ['ankle']
  },
  {
    id: 'standing-side-taps', title: 'Шаги с касанием в стороны',
    description: 'Шагните в сторону и мягко приставьте вторую стопу. Повторите в другую сторону. Держите шаг небольшим.',
    method: 'cardio', zone: 'lower', context: standing, avoidIf: ['ankle', 'knee'], difficulty: 2
  },
  {
    id: 'weight-shift', title: 'Перенос веса из стороны в сторону',
    description: 'Встаньте рядом с устойчивой опорой. Задержитесь с весом на одной ноге, сохраняя обе стопы на полу. Смените сторону.',
    method: 'balance', zone: 'lower', context: standing, avoidIf: ['ankle', 'knee']
  },
  {
    id: 'tandem-stance', title: 'Стойка пятка к носку',
    description: 'Встаньте рядом с устойчивой опорой, поставив одну стопу перед другой. Держите равновесие, затем смените ведущую стопу.',
    method: 'balance', zone: 'lower', context: standing, avoidIf: ['ankle'], perSide: true
  },
  {
    id: 'clock-taps', title: 'Касания стопой по циферблату',
    description: 'Держась за устойчивую опору, легко коснитесь пола свободной стопой спереди, сбоку и сзади. Затем смените ногу.',
    method: 'balance', zone: 'lower', context: standing, avoidIf: ['ankle', 'knee'], perSide: true, difficulty: 2
  },
  {
    id: 'seated-march', title: 'Марш сидя',
    description: 'Сядьте устойчиво. Попеременно приподнимайте одну и другую стопу над полом. Дышите ровно.',
    method: 'cardio', zone: 'lower', context: seated, avoidIf: ['knee']
  },
  {
    id: 'low-step-reach', title: 'Шаг с подъёмом рук',
    description: 'Сделайте небольшой шаг в сторону и поднимите руки до удобной высоты. Вернитесь в центр и смените сторону.',
    method: 'cardio', zone: 'full', context: standing, avoidIf: ['shoulder', 'ankle', 'knee'], difficulty: 2
  },
  {
    id: 'seated-opposite-reach', title: 'Рука и противоположное колено',
    description: 'Сидя, приподнимите колено и потянитесь к нему противоположной ладонью. Чередуйте стороны в спокойном темпе.',
    method: 'cardio', zone: 'full', context: seated, avoidIf: ['lower_back', 'knee']
  },
  {
    id: 'standing-side-reach', title: 'Потягивание в сторону стоя',
    description: 'Поднимите одну руку и мягко потянитесь в сторону, сохраняя стопы на полу. Вернитесь в центр и смените сторону.',
    method: 'mobility', zone: 'core', context: standing, avoidIf: ['shoulder', 'lower_back']
  },
  {
    id: 'seated-pelvic-tilt', title: 'Покачивание таза сидя',
    description: 'Сядьте ближе к краю устойчивого стула. Плавно наклоните таз вперёд и назад в небольшом диапазоне.',
    method: 'mobility', zone: 'core', context: seated, avoidIf: ['lower_back']
  },
  {
    id: 'wall-pushups', title: 'Отжимания от стены',
    description: 'Упритесь ладонями в устойчивую стену. Мягко согните локти, приблизьтесь к стене и вернитесь.',
    method: 'strength', zone: 'upper', context: standing, avoidIf: ['shoulder', 'wrist'], difficulty: 2
  },
  {
    id: 'band-seated-press', title: 'Жим резинки сидя',
    description: 'Расположите целую лёгкую резинку за верхом спины. Мягко выведите кисти вперёд и верните их.',
    method: 'strength', zone: 'upper', context: seated, avoidIf: ['shoulder', 'wrist'], equipment: 'resistance-band', difficulty: 2
  },
  {
    id: 'band-knee-open', title: 'Разведение коленей с резинкой',
    description: 'Сядьте устойчиво с петлёй над коленями. Плавно разведите колени и верните их, удерживая стопы на полу.',
    method: 'strength', zone: 'lower', context: seated, avoidIf: ['knee'], equipment: 'resistance-band'
  },
  {
    id: 'dumbbell-seated-curl', title: 'Сгибание рук с гантелями сидя',
    description: 'Возьмите лёгкие гантели, локти держите у боков. Сгибайте и разгибайте руки плавно, сохраняя запястья ровными.',
    method: 'strength', zone: 'upper', context: seated, avoidIf: ['wrist', 'shoulder'], equipment: 'dumbbells', difficulty: 2
  },
  {
    id: 'dumbbell-suitcase-hold', title: 'Удержание лёгкой гантели сбоку',
    description: 'Встаньте прямо с лёгкой гантелью в одной руке. Дышите ровно и сохраняйте корпус вертикальным. Затем смените руку.',
    method: 'strength', zone: 'core', context: standing, avoidIf: ['lower_back', 'shoulder', 'wrist'], equipment: 'dumbbells', perSide: true, difficulty: 2
  },
  {
    id: 'bag-wall-press', title: 'Удержание мешка у стены',
    description: 'Прижмите ладонями устойчивый мешок к стене и мягко надавите. Оставьте мешок на полу и дышите ровно.',
    method: 'strength', zone: 'upper', context: training, avoidIf: ['shoulder', 'wrist', 'lower_back'], equipment: 'bag-50', difficulty: 2
  },
  {
    id: 'punch-bag-rhythm', title: 'Лёгкие касания груши в ритме',
    description: 'В защитных перчатках легко касайтесь груши то одной, то другой рукой. Сохраняйте спокойный ритм.',
    method: 'striking', zone: 'upper', context: bagPractice, avoidIf: ['shoulder', 'wrist'], equipment: 'punching-bag', difficulty: 2
  },
  {
    id: 'punch-bag-step-reset', title: 'Шаг и касание груши',
    description: 'В защитных перчатках сделайте маленький шаг, легко коснитесь груши и вернитесь в исходное положение. Повторяйте спокойно.',
    method: 'striking', zone: 'full', context: bagPractice, avoidIf: ['shoulder', 'wrist', 'knee', 'ankle'], equipment: 'punching-bag', difficulty: 2
  }
]

export const ADDITIONAL_EXERCISES: Exercise[] = movements.map(movement => ({
  ...movement,
  equipment: movement.equipment ? [movement.equipment] : undefined,
  category: `${movement.method}:${movement.zone}`,
  group: movement.equipment ? 'equipment' : movement.zone === 'core' ? 'full' : movement.zone,
  emojiFallback: '🤸',
  difficulty: movement.difficulty ?? 1,
  intensity: movement.difficulty ?? 1,
  zones: { [movement.zone]: 1 },
  durationSec: 40
}))
