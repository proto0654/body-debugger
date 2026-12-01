import { readJsonEnvelope, writeJsonEnvelope } from './persistence/json-file'
import { nowDate } from '../../shared/domain/clock'
import { getQueuePath } from './persistence/paths'
import {
  emptyQueue,
  localDayIso,
  normalizeQueue,
  shiftQueue,
  type BreakQueue,
  type QueueSkipNote
} from '../../shared/domain/queue'

let queue: BreakQueue = emptyQueue()
let lastNotes: QueueSkipNote[] = []

export function loadQueueStore(): void {
  queue = normalizeQueue(readJsonEnvelope<unknown>(getQueuePath()), localDayIso(nowDate()))
}

export function getBreakQueue(): BreakQueue {
  return {
    slots: queue.slots.map((slot) => ({ ...slot })),
    excludeToday: [...queue.excludeToday],
    excludeDay: queue.excludeDay
  }
}

export function saveBreakQueue(next: BreakQueue): BreakQueue {
  const normalized = normalizeQueue(next, localDayIso(nowDate()))
  writeJsonEnvelope(getQueuePath(), normalized)
  queue = normalized
  return getBreakQueue()
}

export function getLastQueueNotes(): QueueSkipNote[] {
  return [...lastNotes]
}

export function setLastQueueNotes(notes: QueueSkipNote[]): void {
  lastNotes = [...notes]
}

export function consumeQueueSlot(): BreakQueue {
  const shifted = shiftQueue(queue)
  writeJsonEnvelope(getQueuePath(), shifted)
  queue = shifted
  return getBreakQueue()
}
