import type { Session, SessionExtras, SessionStatus } from './session'
import type { Exercise } from './exercise'
import type { AppSettings } from './settings'
import type { UserProgress } from './progress'
import type { DataSnapshot } from './persistence'
import type { PhotoEntry } from './photo'
import type {
  CharacterBranch,
  CharacterBuild,
  CharacterConditionLevel,
  CharacterEmotion,
  CharacterStage
} from './character'
import type { AppChannel } from '../domain/app-identity'
import type { UpdateState } from '../domain/update'
import type { Changeset } from '../domain/changeset'
import type { CatalogFile, ExerciseV2, LlmSettings } from './exercise-v2'
import type { BreakQueue } from '../domain/queue'
import type { GenerateCell } from '../domain/llm-prompt'
import type { ChangesetKind } from '../domain/changeset'

/** Tray visual states from CONCEPT.md §4 / §13 */
export type TrayState = 'idle' | 'soon' | 'standup' | 'success' | 'streak'

/**
 * IPC / session-cycle channel names.
 * trigger → get-current-popup → result → updated → tray:set-state
 * loop-changed — schedule / pause state after every reschedule
 * data:* — main-owned JSON persistence
 */
export const IpcChannels = {
  SessionGetCurrentPopup: 'session:get-current-popup',
  SessionGetLoopState: 'session:get-loop-state',
  SessionLoopChanged: 'session:loop-changed',
  SessionResult: 'session:result',
  SessionUpdated: 'session:updated',
  TraySetState: 'tray:set-state',
  WindowNavigateDashboard: 'window:navigate-dashboard',
  WindowClosePopup: 'window:close-popup',
  WindowOpenPopup: 'window:open-popup',
  SessionPreviewExercise: 'session:preview-exercise',
  SessionStartExercise: 'session:start-exercise',
  WindowResizePopup: 'window:resize-popup',
  DataGetSnapshot: 'data:get-snapshot',
  DataSaveSettings: 'data:save-settings',
  DataApplySelection: 'data:apply-selection',
  DataSaveProgress: 'data:save-progress',
  DataAddWeight: 'data:add-weight',
  DataRemoveWeight: 'data:remove-weight',
  DataUpdated: 'data:updated',
  LabGetState: 'lab:get-state',
  LabCommand: 'lab:command',
  LabChanged: 'lab:changed',
  LabDriver: 'lab:driver',
  LabDriverAck: 'lab:driver-ack',
  LabViewRegister: 'lab:view-register',
  LabBridgeRequest: 'lab:bridge-request',
  PlaybackGetState: 'playback:get-state',
  PlaybackBegin: 'playback:begin',
  PlaybackEnd: 'playback:end',
  PlaybackChanged: 'playback:changed',
  ChronicleGetState: 'chronicle:get-state',
  ChronicleCommand: 'chronicle:command',
  ChronicleChanged: 'chronicle:changed',
  PhotoList: 'photo:list',
  PhotoAdd: 'photo:add',
  PhotoRemove: 'photo:remove',
  PhotosUpdated: 'photos:updated',
  ExerciseListCustom: 'exercise:list-custom',
  ExerciseAddCustom: 'exercise:add-custom',
  ExerciseRemoveCustom: 'exercise:remove-custom',
  ExercisesUpdated: 'exercise:updated',
  AppGetInfo: 'app:get-info',
  AppOpenLogs: 'app:open-logs',
  AppGetLaunchAtLogin: 'app:get-launch-at-login',
  AppSetLaunchAtLogin: 'app:set-launch-at-login',
  AppGetTrayPin: 'app:get-tray-pin',
  AppSetTrayPin: 'app:set-tray-pin',
  AppUpdateState: 'app:update-state',
  AppUpdateCheck: 'app:update-check',
  AppUpdateInstall: 'app:update-install',
  AppUpdateDismiss: 'app:update-dismiss',
  AppUpdateChanged: 'app:update-changed',
  LlmGetConfig: 'llm:get-config',
  LlmSaveConfig: 'llm:save-config',
  LlmSetKey: 'llm:set-key',
  LlmTest: 'llm:test',
  LlmPreviewRequest: 'llm:preview-request',
  LlmRun: 'llm:run',
  LlmCancel: 'llm:cancel',
  LlmGetChangeset: 'llm:get-changeset',
  LlmListChangesets: 'llm:list-changesets',
  LlmToggleOp: 'llm:toggle-op',
  LlmApply: 'llm:apply',
  LlmReview: 'llm:review',
  LlmApplyReviewed: 'llm:apply-reviewed',
  LlmDiscard: 'llm:discard',
  LlmRevert: 'llm:revert',
  LlmChanged: 'llm:changed',
  CatalogList: 'catalog:list',
  CatalogSetStatus: 'catalog:set-status',
  CatalogSetBatchEnabled: 'catalog:set-batch-enabled',
  CatalogRenameBatch: 'catalog:rename-batch',
  CatalogCreateBatch: 'catalog:create-batch',
  CatalogManualEdit: 'catalog:manual-edit',
  CatalogUpdated: 'catalog:updated',
  QueueGet: 'queue:get',
  QueueSave: 'queue:save'
} as const

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels]

/** Why the reminder fired (CONCEPT.md §2) */
export type SessionTriggerReason = 'timer' | 'idle' | 'event' | 'manual'

export interface SessionTriggerPayload {
  reason: SessionTriggerReason
  at: string
}

/** Character visuals for arcade/chronicle preview — not the live Pinia progress. */
export interface SessionPopupCharacter {
  packId: string
  build: CharacterBuild
  stage: CharacterStage
  branch: CharacterBranch
  condition: CharacterConditionLevel
  emotion: CharacterEmotion
}

/** The single exercise the popup must show; main is the source of truth for the active session. */
export interface SessionPopupPayload {
  exercise: Exercise
  sessionId: string
  /**
   * Chronicle preview reuses the same popup engine without writing history.
   * The renderer scopes durable voice rotation away from the live profile.
   */
  preview: boolean
  /** Isolated portrait for preview/arcade; omitted for live reminders. */
  character?: SessionPopupCharacter
}

/** Runtime reminder schedule — derived state, never persisted */
export interface SessionLoopStatePayload {
  paused: boolean
  /** ISO timestamp of the next reminder, null while paused or a popup is open */
  nextTriggerAt: string | null
  /** ISO start of the current wait. Null while paused or a popup is open. */
  countdownAnchorAt: string | null
  /** Frozen ring fill, 0..1, while reminders are paused. */
  heldProgress: number | null
  holdReason?: 'away' | 'popup'
  intervalMinutes: number
}

export interface SessionResultPayload extends SessionExtras {
  sessionId: string
  exerciseId: string
  status: SessionStatus
  durationSec?: number
  skipReason?: string
}

/** Only a durable main-process write may confirm a result to the popup. */
export interface SessionResultResponse {
  saved: boolean
}

export interface SessionUpdatedPayload {
  session: Session
  trayState: TrayState
}

export interface TraySetStatePayload {
  state: TrayState
}

/** The tray opens or focuses the dashboard at a concrete tab. */
export interface WindowNavigateDashboardPayload {
  tab: 'today' | 'settings'
}

export type DataSnapshotPayload = DataSnapshot

export type DataSaveSettingsPayload = AppSettings

export type DataSaveProgressPayload = UserProgress

/** Manual weight measurement from the dashboard (optional layer). */
export interface DataAddWeightPayload {
  weightKg: number
  /** ISO timestamp; defaults to "now" in main */
  at?: string
}

export interface DataRemoveWeightPayload {
  id: string
}

export type DataUpdatedPayload = DataSnapshot

/** Optional photo layer: raw bytes are validated and written by main only. */
export interface PhotoAddPayload {
  bytes: Uint8Array
  mimeType: string
  sessionId?: string
}

export interface PhotoRemovePayload {
  id: string
}

export type PhotoListPayload = PhotoEntry[]

export interface PhotosUpdatedPayload {
  photos: PhotoEntry[]
}

/** User-approved AI exercises (optional layer). */
export interface ExerciseAddCustomPayload {
  exercise: Exercise
}

export interface ExerciseRemoveCustomPayload {
  id: string
}

export type ExerciseListCustomPayload = Exercise[]

export interface ExercisesUpdatedPayload {
  exercises: Exercise[]
}

/**
 * Build identity for «О программе» — lets a tester report the exact build
 * and gives support the profile and log locations without asking for them.
 */
export interface AppInfoPayload {
  version: string
  buildCommit: string
  buildDate: string
  packaged: boolean
  /** Stable prod or the separate dev build; also shown in «О программе». */
  channel: AppChannel
  platform: string
  dataPath: string
  logDir: string
}

export type UpdateStatePayload = UpdateState

/**
 * `reason` explains a refused restart: an open popup must never be interrupted
 * by an update, a not-ready update cannot be installed, and a Mac app that was
 * never moved into Applications cannot swap its unsigned .app in place.
 */
export interface UpdateInstallResult {
  started: boolean
  reason: 'not-ready' | 'popup-open' | 'not-relocated' | null
}

export interface LlmConfigPayload {
  llm: LlmSettings
  hasKey: boolean
}

export interface LlmSaveConfigPayload {
  llm: Partial<LlmSettings>
}

export interface LlmSetKeyPayload {
  key: string
}

export interface LlmPreviewRequestPayload {
  kind: ChangesetKind
  targetSetId?: string
  cells?: GenerateCell[]
  instruction?: string
  aggregates?: unknown
}

export interface LlmPreviewResponsePayload {
  system: string
  user: string
  payload: unknown
  estimatedTokens: number
}

export type LlmRunPayload = LlmPreviewRequestPayload

export interface LlmToggleOpPayload {
  changesetId: string
  index: number
  enabled?: boolean
}

export interface LlmChangedPayload {
  changeset: Changeset
}

export interface CatalogListPayload {
  catalog: CatalogFile
  resolvedCount: number
}

export interface CatalogUpdatedPayload {
  catalog: CatalogFile
}

export interface CatalogSetStatusPayload {
  id: string
  status: 'active' | 'archived'
}

export interface CatalogSetBatchEnabledPayload {
  id: string
  enabled: boolean
}

export interface CatalogRenameBatchPayload {
  id: string
  name: string
}

export interface CatalogCreateBatchPayload {
  name: string
}

export interface CatalogManualEditPayload {
  id: string
  patch: Partial<{
    title: string
    description: string
    timer: ExerciseV2['timer']
    reps: ExerciseV2['reps']
    intensity: ExerciseV2['intensity']
    zones: ExerciseV2['zones']
    avoidIf: ExerciseV2['avoidIf']
    context: ExerciseV2['context']
    method: ExerciseV2['method']
  }>
  reason?: string
}

export type BreakQueuePayload = BreakQueue
