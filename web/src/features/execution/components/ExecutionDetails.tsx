import * as api from '../../../api/generated/endpoints';
import type { ActivityTagVO, DayPlanItemVO, ExecutionSegmentVO, ExecutionStatus, UnplannedActivityVO } from '../../../api/generated/model';
import { RangeFields, readRange, requestOptions, TagField, type DayForm } from '../../dayplan/components/DayDialog';
import { displayDuration, displayRange, displayTime, formatLocal } from '../../dayplan/components/DayFrame';

export const statusLabels: Record<ExecutionStatus, string> = {
  NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', INCOMPLETE: '未完成',
};

type Owner = { item: DayPlanItemVO; activity?: never } | { activity: UnplannedActivityVO; item?: never };

function actionVersion(baseVersion: number) {
  return { baseVersion };
}

export function stopTimerForm(segment: ExecutionSegmentVO, zone: string, defaultEnd?: string): DayForm {
  return {
    title: '修正结束时刻', submitLabel: '停止计时',
    content: <>
      <label>开始时刻 <input readOnly value={formatLocal(segment.startedAt, zone).replace('T', ' ')} /></label>
      <label>结束时刻 <input name="end" type="datetime-local" required defaultValue={defaultEnd} /></label>
    </>,
    submit: (data, key) => api.stopTimer(segment.segmentId, {
      baseVersion: segment.version, endedAt: { local: String(data.get('end')) },
    }, requestOptions(key)),
  };
}

export function createUnplannedForm(date: string, tags: ActivityTagVO[]): DayForm {
  return {
    title: '记录计划外活动', submitLabel: '保存',
    content: <>
      <label>活动名称 <input name="name" required maxLength={120} /></label>
      <TagField tags={tags} />
      <RangeFields required={false} />
      <label>备注（选填）<textarea name="note" /></label>
    </>,
    submit: (data, key) => {
      const note = String(data.get('note') ?? '').trim();
      return api.createUnplannedActivity(date, {
        name: String(data.get('name')).trim(), activityTagId: String(data.get('activityTagId')),
        ...(data.get('start') || data.get('end') ? { timeRange: readRange(data) } : {}),
        ...(note ? { note } : {}),
      }, requestOptions(key));
    },
  };
}

type TimerProps = Owner & {
  running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
};

export function TimerButtons({ item, activity, running, commandsDisabled, openForm, run }: TimerProps) {
  const version = item?.execution.version ?? activity?.version;
  const ownerId = item?.planItemId ?? activity?.unplannedActivityId;
  const actions = item?.allowedActions ?? activity?.allowedActions ?? [];
  const blocked = item?.blockedActions ?? activity?.blockedActions ?? [];
  const resume = item?.execution.status === 'COMPLETED' || item?.execution.status === 'INCOMPLETE';
  const startBlock = blocked.find((entry) => entry.action === 'START_TIMER');
  const resumeRequired = startBlock?.reason === 'EXECUTION_NOT_RESUMED';
  function start() {
    if (version == null) return;
    const form: DayForm = {
      title: running ? '停止并开始' : resume ? '恢复执行并开始计时' : '开始计时',
      submitLabel: running ? '停止并开始' : resume ? '恢复执行' : '开始计时',
      content: running ? <p>停止「{running.ownerName}」的计时并开始「{item?.title ?? activity?.name}」的计时。{resume && '同时将此计划项恢复为进行中。'}</p>
        : resume ? <p>将「{item?.title}」恢复为进行中，并开始计时。</p> : undefined,
      submit: (_, key) => {
        const payload = { baseVersion: version, ...(running ? { stopRunningSegmentId: running.segmentId } : {}) };
        return item ? api.startPlanItemTimer(item.planItemId, { ...payload, ...(resume ? { resumeExecution: true } : {}) }, requestOptions(key))
          : api.startUnplannedActivityTimer(activity!.unplannedActivityId, payload, requestOptions(key));
      },
    };
    if (running || resume) openForm(form);
    else run(form);
  }
  if (actions.includes('STOP_TIMER') && running && running.ownerId === ownerId) {
    return <button className="button-secondary" type="button" disabled={commandsDisabled} onClick={() => run({
      title: '停止计时', submitLabel: '现在停止',
      submit: (_, key) => api.stopTimer(running.segmentId, { baseVersion: running.version }, requestOptions(key)),
    })}>现在停止</button>;
  }
  if (!actions.includes('START_TIMER') && !startBlock) return null;
  return <button type="button" className="button-secondary" disabled={commandsDisabled || (!!startBlock && !resumeRequired)}
    title={resumeRequired ? '确认恢复后开始计时' : startBlock?.reason} onClick={start}>{resumeRequired ? '恢复执行' : '开始计时'}</button>;
}

type DetailsProps = Owner & {
  zone: string;
  tags: ActivityTagVO[];
  running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
};

export function ExecutionDetails({ item, activity, zone, tags, running, commandsDisabled, openForm, run }: DetailsProps) {
  const execution = item?.execution ?? activity!;
  const version = execution.version;
  const actions: readonly (DayPlanItemVO['allowedActions'][number] | UnplannedActivityVO['allowedActions'][number])[] =
    item?.allowedActions ?? activity?.allowedActions ?? [];
  const note = execution.note;
  const isVoid = !!activity?.voided;
  const id = item?.planItemId ?? activity!.unplannedActivityId;
  const ownerName = item?.title ?? activity!.name;
  const activeRunning = running?.ownerId === id ? running : undefined;
  const status = item?.execution.status;
  const [canEditNote, canAddSegment] = [actions.includes('EDIT_NOTE') || (!item && actions.includes('EDIT')), actions.includes('ADD_SEGMENT')];

  function editNote() {
    let baseVersion = version;
    openForm({
      title: '编辑执行备注', submitLabel: '保存',
      content: <label>备注 <textarea name="note" defaultValue={note?.text} /></label>,
      submit: (data, key) => {
        const payload = { baseVersion, note: String(data.get('note') ?? '').trim() || null };
        return item ? api.updatePlanItemExecution(id, payload, requestOptions(key)) : api.updateUnplannedActivity(id, payload, requestOptions(key));
      },
      resolveConflict: async (problem) => {
        if (!problem.versionConflict) return false;
        baseVersion = problem.versionConflict.currentVersion;
        return true;
      },
    });
  }

  function noteAction() {
    const restore = note?.voided;
    run({
      title: restore ? '撤销备注作废' : '作废备注', submitLabel: restore ? '撤销作废' : '作废备注',
      submit: (_, key) => {
        const request = requestOptions(key);
        const payload = actionVersion(version);
        if (item) return restore ? api.restorePlanItemNote(id, payload, request) : api.voidPlanItemNote(id, payload, request);
        return restore ? api.restoreUnplannedActivityNote(id, payload, request) : api.voidUnplannedActivityNote(id, payload, request);
      },
    });
  }

  function editActivity() {
    if (!activity) return;
    openForm({
      title: '编辑计划外活动', submitLabel: '保存',
      content: <>
        <label>活动名称 <input name="name" defaultValue={activity.name} required maxLength={120} /></label>
        <TagField tags={tags} value={activity.activityTag.activityTagId} />
      </>,
      submit: (data, key) => api.updateUnplannedActivity(id, {
        baseVersion: version, name: String(data.get('name')).trim(), activityTagId: String(data.get('activityTagId')),
      }, requestOptions(key)),
    });
  }

  function segmentEdit(segment?: ExecutionSegmentVO) {
    openForm({
      title: segment ? '修改执行时段' : '补录时段', submitLabel: '保存',
      content: <RangeFields start={segment ? formatLocal(segment.startedAt, zone) : undefined}
        end={segment?.endedAt ? formatLocal(segment.endedAt, zone) : undefined} />,
      submit: (data, key) => {
        const original = segment?.endedAt ? { startAt: segment.startedAt, endAt: segment.endedAt } : undefined;
        const timeRange = readRange(data, original, zone);
        if (segment) return api.updateExecutionSegment(segment.segmentId, { baseVersion: segment.version, timeRange }, requestOptions(key));
        return item ? api.createPlanItemExecutionSegment(id, { baseVersion: version, timeRange }, requestOptions(key))
          : api.createUnplannedActivityExecutionSegment(id, { timeRange }, requestOptions(key));
      },
    });
  }

  function segmentAction(segment: ExecutionSegmentVO) {
    const restore = segment.voided;
    openForm({
      title: restore ? '撤销执行时段作废' : '作废执行时段', submitLabel: restore ? '确认撤销作废' : '确认作废',
      danger: !restore,
      content: <p>{ownerName} · {displayTime(segment.startedAt, zone)}—{segment.endedAt ? displayTime(segment.endedAt, zone) : '计时中'}</p>,
      submit: (_, key) => restore ? api.restoreExecutionSegment(segment.segmentId, actionVersion(segment.version), requestOptions(key))
        : api.voidExecutionSegment(segment.segmentId, actionVersion(segment.version), requestOptions(key)),
    });
  }

  function activityAction() {
    openForm({
      title: isVoid ? '撤销活动作废' : '作废计划外活动', submitLabel: isVoid ? '确认撤销作废' : '确认作废',
      danger: !isVoid,
      content: <p>「{ownerName}」{isVoid ? '及随活动作废的时段将恢复。' : '及其有效时段将作废。'}</p>,
      submit: (_, key) => isVoid ? api.restoreUnplannedActivity(id, actionVersion(version), requestOptions(key))
        : api.voidUnplannedActivity(id, actionVersion(version), requestOptions(key)),
    });
  }

  function changeStatus(next: ExecutionStatus) {
    if (next === status) return;
    const needsStop = activeRunning && (next === 'COMPLETED' || next === 'INCOMPLETE');
    const form: DayForm = {
      title: needsStop ? '停止计时并更新执行状态' : '更新执行状态',
      submitLabel: '确认', content: <p>将「{ownerName}」标为{statusLabels[next]}。{needsStop && '进行中的计时将同时结束。'}</p>,
      submit: (_, key) => api.updatePlanItemExecutionStatus(id, {
        baseVersion: version, status: next, ...(needsStop ? { stopRunningSegmentId: activeRunning.segmentId } : {}),
      }, requestOptions(key)),
    };
    if (needsStop) openForm(form);
    else run(form);
  }

  return <>
    <section className="day-detail-section stack" aria-label="执行概况">
      <h3>执行概况</h3>
      {item && status && <label className="day-row">执行状态
        <select aria-label="执行状态" value={status} disabled={commandsDisabled || !actions.includes('CHANGE_STATUS')}
          onChange={(event) => changeStatus(event.currentTarget.value as ExecutionStatus)}>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      <p>实际耗时 <strong>{isVoid ? '不计入' : displayDuration(execution.actualSeconds)}</strong></p>
      <div className="day-actions">
        {activity && actions.includes('EDIT') && <button type="button" className="button-secondary"
          disabled={commandsDisabled} onClick={editActivity}>编辑活动</button>}
        {activity && (actions.includes('VOID') || actions.includes('RESTORE')) && <button type="button" className="button-secondary"
          disabled={commandsDisabled} onClick={activityAction}>{isVoid ? '撤销活动作废' : '作废活动'}</button>}
      </div>
      <h3>执行时段</h3>
      {execution.segments.map((segment) => <div className="day-row" key={segment.segmentId}>
        <span className={segment.voided ? 'day-voided' : undefined}>
          {segment.endedAt ? displayRange({ startAt: segment.startedAt, endAt: segment.endedAt }, zone)
            : `${displayTime(segment.startedAt, zone)}—计时中`}
        </span>
        {segment.voided && <span className="day-badge">{segment.voidSource === 'ACTIVITY' ? '随活动作废' : '已作废'}</span>}
        {segment.endedAt && !isVoid && <details>
          <summary aria-label="执行时段操作">⋯</summary>
          <div className="day-actions">
            {!segment.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit(segment)}>修改时段</button>}
            <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentAction(segment)}>
              {segment.voided ? '撤销作废' : '作废时段'}
            </button>
          </div>
        </details>}
        {segment.state === 'RUNNING' && <button type="button" className="day-link" disabled={commandsDisabled}
          onClick={() => openForm(stopTimerForm(segment, zone))}>修正结束时刻</button>}
      </div>)}
      {canAddSegment && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit()}>补录时段</button>}
    </section>
    <section className="day-detail-section stack" aria-label="备注">
      <h3>备注</h3>
      {note && <p><span className={note.voided ? 'day-voided' : undefined}>{note.text}</span>
        {note.voided && <span className="day-badge">已作废</span>}</p>}
      {canEditNote && !note?.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={editNote}>编辑备注</button>}
      {note && !isVoid && <details>
        <summary aria-label="备注操作">⋯</summary>
        <button type="button" className="day-link" disabled={commandsDisabled} onClick={noteAction}>{note.voided ? '撤销备注作废' : '作废备注'}</button>
      </details>}
    </section>
  </>;
}
