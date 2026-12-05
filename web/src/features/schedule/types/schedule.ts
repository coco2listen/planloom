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
  fixedOccupied: boolean;
  allocatable: boolean;
}

export type EffectiveScheduleSource = 'BASE_TEMPLATE' | 'EXCEPTION' | 'UNCONFIGURED' | 'UNSCHEDULED' | 'MIXED';

export interface EffectiveScheduleDayVO {
  businessDate: string;
  startAt: string;
  endAt: string;
  configured: boolean;
  source: EffectiveScheduleSource;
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

export interface ScheduleExceptionVO {
  exceptionId: string;
  businessDate: string;
  changedSlotSummary: string[];
  slots: EffectiveSlotVO[];
  editable: boolean;
}

export interface ExceptionSlotDTO {
  start: LocalDateTimeDTO | null;
  end: LocalDateTimeDTO | null;
  activityTagId: string;
  fixedOccupied: boolean;
}

export interface CreateScheduleExceptionDTO {
  businessDate: string;
  slots: ExceptionSlotDTO[];
}

export interface UpdateScheduleExceptionDTO {
  slots: ExceptionSlotDTO[];
}

export interface ScheduleTemplateSlotDTO {
  startTime: string;
  endTime: string;
  activityTagId: string;
  fixedOccupied: boolean;
}

export interface ScheduleTemplateSlotVO extends Omit<ScheduleTemplateSlotDTO, 'activityTagId'> {
  crossesMidnight: boolean;
  activityTag: ActivityTagRefVO;
  allocatable: boolean;
}

export interface ScheduleTemplateVO {
  baseSlots: ScheduleTemplateSlotVO[];
}

export interface SaveScheduleTemplateDTO {
  baseSlots: ScheduleTemplateSlotDTO[];
}

export interface ScheduleSettingsVO {
  focusMinutes: number;
  restMinutes: number;
  researchAdviceEnabled: boolean;
}

export interface UpdateScheduleSettingsDTO {
  focusMinutes?: number;
  restMinutes?: number;
  researchAdviceEnabled?: boolean;
}

export interface SchedulePageVO {
  configured: boolean;
  dayBoundary: { localTime: string; timezone: string };
  template: ScheduleTemplateVO | null;
  activityTags: ActivityTagVO[];
  settings: ScheduleSettingsVO;
  repetitionSettings: RepetitionSettingsVO;
}
