import type { RepetitionSettingsVO } from '../../repetition/types/repetition';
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
  activityTag: ActivityTagRefVO | null;
  source: EffectiveScheduleSource;
  continuedFrom: string | null;
  continuesUntil: string | null;
  activityName: string | null;
  fixedOccupied: boolean;
  allocatable: boolean;
}

export type EffectiveScheduleSource = 'BASE_TEMPLATE' | 'WEEKDAY_OVERRIDE' | 'EXCEPTION' | 'UNCONFIGURED' | 'UNSCHEDULED' | 'MIXED';

export interface EffectiveScheduleDayVO {
  businessDate: string;
  startAt: string;
  endAt: string;
  configured: boolean;
  source: EffectiveScheduleSource;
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
  effectiveAt: string;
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

export interface ScheduleTemplateSlotDTO {
  startTime: string;
  endTime: string;
  activityTagId: string;
  activityName?: string | null;
  fixedOccupied: boolean;
}

export interface ScheduleTemplateVersionVO {
  versionId: string;
  effectiveAt: string;
  savedAt: string;
  superseded: boolean;
}

export interface ScheduleTemplateSlotVO extends Omit<ScheduleTemplateSlotDTO, 'activityTagId'> {
  crossesMidnight: boolean;
  activityTag: ActivityTagRefVO;
  allocatable: boolean;
}

export interface ScheduleTemplateVO {
  version: ScheduleTemplateVersionVO;
  baseSlots: ScheduleTemplateSlotVO[];
  weekdayOverrides: { weekday: number; slots: ScheduleTemplateSlotVO[] }[];
}

export interface SaveScheduleTemplateDTO {
  baseSlots: ScheduleTemplateSlotDTO[];
  weekdayOverrides: { weekday: number; slots: ScheduleTemplateSlotDTO[] }[];
  todayRemaining?: 'USE_NEW' | 'KEEP_OLD';
}

export interface ScheduleTemplateVersionPageVO {
  items: ScheduleTemplateVersionVO[];
  total: number;
  nextCursor: string | null;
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

type ScheduleAction = 'SAVE_TEMPLATE' | 'CREATE_EXCEPTION';

export interface SchedulePageVO {
  configured: boolean;
  dayBoundary: { localTime: string; timezone: string };
  template: ScheduleTemplateVO | null;
  todayKeepsOld: boolean;
  todayHasException: boolean;
  nextSevenDays: EffectiveScheduleDayVO[];
  selectedDay: EffectiveScheduleDayVO;
  exceptions: { upcoming: ScheduleExceptionVO[]; expired: ScheduleExceptionSummaryVO[] };
  activityTags: ActivityTagVO[];
  settings: ScheduleSettingsVO;
  repetitionSettings: RepetitionSettingsVO;
  allowedActions: ScheduleAction[];
  blockedActions: { action: ScheduleAction; reason: 'SCHEDULE_NOT_CONFIGURED' }[];
}
