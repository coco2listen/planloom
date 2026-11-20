import type { CoverageIssueVO } from '../../../types/api';
import type { LocalDateTimeDTO, TimeRange } from '../../../types/business-time';

export type ActivityTagCategory = 'TASK' | 'LIFE';
export type ColorKey = 'study' | 'review' | 'practice' | 'work' | 'planning'
  | 'meal' | 'exercise' | 'sleep' | 'rest' | 'free';

export interface ActivityTagRefVO {
  activityTagId: string;
  name: string;
  category: ActivityTagCategory;
  builtinCode: string | null;
  colorKey: string | null;
}

export interface ActivityTagVO extends ActivityTagRefVO {
  version: number;
  colorKey: ColorKey | null;
  includeInPlan: boolean;
  disabledAt: string | null;
  allowedActions: ('UPDATE' | 'DISABLE' | 'ENABLE')[];
}

export interface ActivityTagListVO {
  items: ActivityTagVO[];
  total: number;
}

export interface CreateActivityTagDTO {
  name: string;
  category: ActivityTagCategory;
  colorKey: ColorKey;
  includeInPlan?: boolean;
}

export interface UpdateActivityTagDTO {
  baseVersion: number;
  name?: string;
  colorKey?: ColorKey;
  includeInPlan?: boolean;
}

interface EffectiveSlotVO {
  timeRange: TimeRange;
  startLocal: string;
  endLocal: string;
  anchoredStart: boolean;
  anchoredEnd: boolean;
  activityTag: ActivityTagRefVO;
  activityName: string | null;
  fixedOccupied: boolean;
  allocatable: boolean;
}

export interface EffectiveScheduleDayVO {
  businessDate: string;
  startAt: string;
  endAt: string;
  configured: boolean;
  source: 'WEEK_TEMPLATE' | 'EXCEPTION' | 'NOT_CONFIGURED';
  templateVersionId: string | null;
  exceptionId: string | null;
  slots: EffectiveSlotVO[];
  budget: {
    allocatableMinutes: number | null;
    byTag: { activityTag: ActivityTagRefVO; minutes: number }[];
    fixedOccupiedMinutes: number;
  };
}

export interface EffectiveScheduleVO {
  days: EffectiveScheduleDayVO[];
  focusMinutes: number;
  restMinutes: number;
  researchAdviceEnabled: boolean;
}

export interface ScheduleExceptionSummaryVO {
  exceptionId: string;
  businessDate: string;
  changedSlotSummary: string[];
}

export interface ScheduleExceptionVO extends ScheduleExceptionSummaryVO {
  version: number;
  slots: EffectiveSlotVO[];
  editable: boolean;
}

export interface ExceptionSlotDTO {
  start: LocalDateTimeDTO | null;
  end: LocalDateTimeDTO | null;
  activityTagId: string;
  activityName?: string | null;
  fixedOccupied: boolean;
}

export interface CreateScheduleExceptionDTO {
  businessDate: string;
  slots: ExceptionSlotDTO[];
}

export interface UpdateScheduleExceptionDTO {
  baseVersion: number;
  slots: ExceptionSlotDTO[];
}

export interface DeleteScheduleExceptionParams {
  baseVersion: number;
}

type WeekTemplateVersionState = 'CURRENT' | 'PENDING' | 'PAST';

export interface WeekTemplateVersionVO {
  versionId: string;
  version: number;
  effectiveFromDate: string;
  state: WeekTemplateVersionState;
  updatedAt: string;
}

export interface WeekTemplateVersionPageVO {
  items: {
    versionId: string;
    effectiveFromDate: string;
    state: WeekTemplateVersionState;
    slotCountsByWeekday: number[];
    sameAcrossWeek: boolean;
    exceptionCount: number;
  }[];
  total: number;
  nextCursor: string | null;
}

interface WeekTemplateSlotVO {
  weekday: number;
  start: string;
  end: string;
  crossesMidnight: boolean;
  activityTag: ActivityTagRefVO;
  activityName: string | null;
  fixedOccupied: boolean;
  allocatable: boolean;
}

interface CoverageVO {
  complete: boolean;
  issues: CoverageIssueVO[];
}

export interface WeekTemplateVO {
  versionId: string | null;
  slots: WeekTemplateSlotVO[];
  coverage: CoverageVO;
}

export interface WeekTemplateSlotDTO {
  weekday: number;
  start: string;
  end: string;
  activityTagId: string;
  activityName?: string | null;
  fixedOccupied: boolean;
}

export interface WeekTemplateDraftDTO {
  baseCurrentVersionId: string | null;
  basePendingVersionId: string | null;
  basePendingVersion: number | null;
  effectiveFromDate: string;
  slots: WeekTemplateSlotDTO[];
}

export interface SaveWeekTemplateDTO extends WeekTemplateDraftDTO {
  previewBasis: string;
}

export interface WeekTemplatePreviewVO {
  previewBasis: string;
  effectiveFromDate: string;
  changes: { weekday: number; before: WeekTemplateSlotVO[]; after: WeekTemplateSlotVO[] }[];
  firstEffectiveDates: { weekday: number; date: string }[];
  budgetDeltas: { weekday: number; activityTag: ActivityTagRefVO; deltaMinutes: number }[];
  totalDeltaMinutesByWeekday: number[];
  coverage: CoverageVO;
}

export interface ScheduleSettingsVO {
  version: number;
  focusMinutes: number;
  restMinutes: number;
  researchAdviceEnabled: boolean;
}

export interface UpdateScheduleSettingsDTO {
  baseVersion: number;
  focusMinutes?: number;
  restMinutes?: number;
  researchAdviceEnabled?: boolean;
}

type ScheduleAction = 'SAVE_WEEK_TEMPLATE' | 'CREATE_EXCEPTION';

export interface SchedulePageVO {
  configured: boolean;
  dayBoundary: { localTime: string; timezone: string };
  currentVersion: WeekTemplateVersionVO | null;
  pendingVersion: WeekTemplateVersionVO | null;
  template: WeekTemplateVO | null;
  exampleTemplate: WeekTemplateVO | null;
  exampleUnavailableReason: string | null;
  selectedDay: EffectiveScheduleDayVO;
  exceptions: { upcoming: ScheduleExceptionVO[]; expired: ScheduleExceptionSummaryVO[] };
  activityTags: ActivityTagVO[];
  settings: ScheduleSettingsVO;
  repetitionSettings: {
    version: number;
    round1Days: number;
    round2Days: number;
    round3Days: number;
    round4Days: number;
    round5Days: number;
  };
  allowedActions: ScheduleAction[];
  blockedActions: { action: ScheduleAction; reason: 'SCHEDULE_NOT_CONFIGURED' }[];
}
