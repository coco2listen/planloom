import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { FieldRow } from '../../../components/common/FieldRow';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ProblemError, TransportError } from '../../../lib/http';
import { useOnServiceRecovery } from '../../../app/service-health';
import { SettingsPathRow, shortSettingsPath } from '../../settings/components/SettingsPathRow';
import { SettingsReadState } from '../../settings/components/SettingsReadState';
import {
  installIntegrations, integrationDirectoryQueryKey, integrationQueryKey,
  isPlanningIntegrationPartiallyInstalled, useGetIntegrationStatus,
} from '../api/integration';
import { integrationClientNames as clientNames, partialIntegrationLabel } from '../types/integration';
import type {
  IntegrationCheckFailureReason, IntegrationClient, IntegrationClientStatusVO, IntegrationConflictVO,
  IntegrationFailureCode, IntegrationInstallItemVO, IntegrationItemDTO, IntegrationKind, IntegrationStatusVO, ProgramState,
} from '../types/integration';
import './IntegrationPanel.css';

const kinds: IntegrationKind[] = ['MCP', 'SKILL'];
const kindLabel = { MCP: 'MCP', SKILL: 'Skill' };
const programLabels: Record<ProgramState, string> = {
  AVAILABLE: '可执行', NOT_INSTALLED: '程序未安装', PATH_INVALID: '程序路径已失效', UNKNOWN: '无法确认',
};
const failureLabels: Record<IntegrationFailureCode, string> = {
  PROGRAM_NOT_INSTALLED: '程序未安装。',
  PATH_INVALID: '程序路径已失效。',
  EXECUTION_FAILED: '执行失败。',
  TIMEOUT: '执行超时。',
  VERIFICATION_FAILED: '检查发现该项尚未安装。',
};
const directoryLabels: Record<string, string> = {
  INTEGRATION_DIRECTORY_INVALID: '需绝对路径',
  INTEGRATION_DIRECTORY_NOT_FOUND: '目录不存在',
  INTEGRATION_DIRECTORY_NOT_WRITABLE: '目录不可写',
  INTEGRATION_DIRECTORY_FORBIDDEN: '目录受保护',
};
const checkTime = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const installerHelp = '请在 AI 客户端配置 Planloom MCP 和 Skill。';

type DirectoryDraft = { input: string; revision: number };
type DirectoryEdit = {
  initialDraft?: DirectoryDraft;
  initialSelection?: DirectoryDraft;
  finish?: { draft: DirectoryDraft; restoreFocus: boolean };
};
type DialogState =
  | { type: 'failures'; directory: string; items: IntegrationInstallItemVO[] }
  | { type: 'check'; title: string; objects?: string[]; error?: boolean };

function itemState(client: IntegrationClientStatusVO | undefined, kind: IntegrationKind) {
  return kind === 'MCP' ? client?.mcp.state : client?.skills.state;
}

function directoryProblem(error: unknown) {
  if (!(error instanceof ProblemError)) return;
  const label = directoryLabels[error.problem.code];
  if (label) return { label, message: error.message };
}

function checkFailure(reason: IntegrationCheckFailureReason, client: IntegrationClient, program: ProgramState, kind: IntegrationKind) {
  return {
    INSTALLER_UNAVAILABLE: '无法运行共用安装器。' + installerHelp,
    PROGRAM_UNAVAILABLE: programLabels[program] + '。' + installerHelp,
    TIMEOUT: '读取 ' + clientNames[client] + ' 配置超时。',
    EXECUTION_FAILED: kind === 'SKILL' ? '无法核对发行包或已安装的 Skill 文件。' : client === 'CODEX'
      ? '无法确认 Codex MCP 是否可用。请检查 Codex 中的 Planloom MCP 是否已启用。'
      : '无法执行 Claude Code 配置检查。',
    UNPARSEABLE_OUTPUT: '无法识别安装状态检查的结果。',
  }[reason];
}

function sameItem(first: IntegrationItemDTO, second: IntegrationItemDTO) {
  return first.client === second.client && first.kind === second.kind;
}

function installationSelection(client: IntegrationClientStatusVO, outcomes: IntegrationInstallItemVO[]) {
  if (outcomes.some(item => item.client === client.client && ['FAILED', 'UNCONFIRMED'].includes(item.outcome))) return [];
  return kinds.filter(kind => {
    const state = itemState(client, kind);
    return (state !== 'CONFLICT' || kind === 'SKILL') && state !== 'UNKNOWN';
  })
    .map(kind => ({ client: client.client, kind }));
}

function installationSummary(items: IntegrationInstallItemVO[], status: IntegrationStatusVO) {
  const installed = new Map<IntegrationClient, IntegrationKind[]>();
  const written: string[] = [];
  for (const item of items) {
    if (item.outcome !== 'INSTALLED' && item.outcome !== 'ALREADY_INSTALLED') continue;
    if (item.client === 'CODEX' && item.kind === 'MCP'
      && status.clients.find(client => client.client === item.client)?.mcp.state !== 'INSTALLED') {
      written.push(clientNames[item.client] + ' 的 MCP');
    } else {
      installed.set(item.client, [...installed.get(item.client) ?? [], item.kind]);
    }
  }
  const completed = [...installed].map(([client, entries]) => clientNames[client] + ' 的 ' + entries.map(kind => kindLabel[kind]).join(' 与 '));
  return [
    completed.length ? '已安装 ' + completed.join('、') : '',
    written.length ? '已写入 ' + written.join('、') : '',
  ].filter(Boolean).join('，');
}

export function IntegrationPanel({ connected }: { connected: boolean }) {
  const directoryId = useId();
  const [draft, setDraft] = useState<DirectoryDraft>();
  const [selected, setSelected] = useState<DirectoryDraft>();
  const [directoryEdit, setDirectoryEdit] = useState<DirectoryEdit>();
  const [copiedDirectory, setCopiedDirectory] = useState<{ path: string; status: string }>();
  const directoryForm = useRef<HTMLFormElement>(null);
  const editDirectoryButton = useRef<HTMLButtonElement>(null);
  const restoreDirectoryFocus = useRef(false);
  const submitted = useRef<DirectoryDraft>(undefined);
  const revision = useRef(0);
  const checkId = selected && directoryId + '-' + selected.revision;
  const currentCheck = draft === selected;
  const read = useGetIntegrationStatus(selected?.input, connected && currentCheck, checkId);
  const query = useQueryClient();
  const [lastRead, setLastRead] = useState<{ status: IntegrationStatusVO; updatedAt: number }>();
  const [reports, setReports] = useState<Record<string, IntegrationInstallItemVO[]>>({});
  const [activeClient, setActiveClient] = useState<IntegrationClient>();
  const [dialog, setDialog] = useState<DialogState>();
  const [blockedCheck, setBlockedCheck] = useState<{ checkId?: string; error: unknown }>();
  const queueRunning = useRef(false);
  const { toast, showToast, dismissToast } = useDesignToast();
  const latest = !activeClient && currentCheck && read.isSuccess && !read.isFetching ? read.data.data.data : undefined;
  const confirmed = latest && (latest.directory || !selected) ? latest : undefined;
  const data = confirmed ?? lastRead?.status;
  useEffect(() => {
    if (!confirmed) return;
    setLastRead({ status: confirmed, updatedAt: read.dataUpdatedAt });
    if (selected && confirmed.directory && confirmed.directory.path === confirmed.recordedDirectory?.path) {
      query.setQueryData(integrationQueryKey, read.data);
    }
  }, [confirmed, selected, query, read.data, read.dataUpdatedAt]);

  const directoryInput = draft?.input ?? data?.recordedDirectory?.path ?? '';
  const directory = latest?.directory?.path;
  const visibleDirectory = directory ?? directoryInput;
  const blocked = currentCheck && blockedCheck && blockedCheck.checkId === checkId;
  const directoryError = currentCheck ? directoryProblem(read.error ?? (blocked ? blockedCheck.error : undefined)) : undefined;
  const checking = currentCheck && read.isFetching && !activeClient && (selected !== undefined || data !== undefined);
  const nativeSetup = Boolean(data?.clients.length
    && data.clients.every(client => client.mcp.checkFailure === 'INSTALLER_UNAVAILABLE'
      && client.skills.checkFailure === 'INSTALLER_UNAVAILABLE'));
  const canInstall = connected && directory !== undefined && !activeClient && !blocked;
  const outcomes = data?.directory ? reports[data.directory.path] ?? [] : [];

  useEffect(() => {
    const finish = directoryEdit?.finish;
    if (!directory || !finish || finish.draft !== draft) return;
    restoreDirectoryFocus.current = finish.restoreFocus && Boolean(directoryForm.current?.contains(document.activeElement));
    setDirectoryEdit(undefined);
  }, [directory, directoryEdit, draft]);

  useLayoutEffect(() => {
    if (directoryEdit || !restoreDirectoryFocus.current) return;
    restoreDirectoryFocus.current = false;
    editDirectoryButton.current?.focus();
  }, [directoryEdit]);

  function checkDirectory() {
    if (!connected || queueRunning.current || !draft || submitted.current === draft) return false;
    submitted.current = draft;
    setSelected(draft);
    return true;
  }

  function finishDirectory(restoreFocus: boolean) {
    if (!directoryEdit || !connected || queueRunning.current) return;
    if (!draft || (currentCheck && directory)) {
      if (restoreFocus && directoryInput && !read.isFetching) void refresh();
      restoreDirectoryFocus.current = restoreFocus;
      setDirectoryEdit(undefined);
      return;
    }
    setDirectoryEdit({ ...directoryEdit, finish: { draft, restoreFocus } });
    if (!checkDirectory() && restoreFocus && currentCheck && !read.isFetching) void refresh();
  }

  function cancelDirectory() {
    if (!directoryEdit) return;
    submitted.current = directoryEdit.initialSelection;
    setDraft(directoryEdit.initialDraft);
    setSelected(directoryEdit.initialSelection);
    restoreDirectoryFocus.current = true;
    setDirectoryEdit(undefined);
  }

  async function copyDirectory() {
    try {
      await navigator.clipboard.writeText(visibleDirectory);
      setCopiedDirectory({ path: visibleDirectory, status: '已复制' });
    } catch {
      setCopiedDirectory({ path: visibleDirectory, status: '复制失败' });
    }
  }

  async function refresh() {
    if (!connected || queueRunning.current) return;
    if (!currentCheck) {
      checkDirectory();
      return;
    }
    const next = await read.refetch({ cancelRefetch: false });
    if (!next.isSuccess) return;
    const status = next.data.data.data;
    if (!status.directory) return;
    setBlockedCheck(current => current?.checkId === checkId ? undefined : current);
    const path = status.directory.path;
    setReports(current => ({
      ...current,
      [path]: (current[path] ?? []).filter(item => {
        if (item.outcome === 'FAILED') return true;
        const state = itemState(status.clients.find(client => client.client === item.client), item.kind);
        return state === 'UNKNOWN' || (item.outcome === 'CONFLICT' && state === 'CONFLICT');
      }),
    }));
  }

  useOnServiceRecovery(() => {
    if (blocked || outcomes.some(item => item.outcome === 'UNCONFIRMED')) void refresh();
  });

  function recordOutcomes(path: string, items: IntegrationInstallItemVO[]) {
    setReports(current => ({
      ...current,
      [path]: [...(current[path] ?? []).filter(item => !items.some(next => sameItem(item, next))), ...items],
    }));
  }

  async function submit(items: IntegrationItemDTO[]) {
    if (!canInstall || !directory || !data || items.length === 0 || queueRunning.current) return;
    const statusKey = integrationDirectoryQueryKey(selected?.input, checkId);
    if (query.isFetching({ queryKey: statusKey, exact: true })) return;
    queueRunning.current = true;
    setDialog(undefined);
    dismissToast();
    const results: IntegrationInstallItemVO[] = [];
    let status = data;
    let rejection: DialogState | undefined;
    try {
      for (const { client } of data.clients) {
        const selection = items.filter(item => item.client === client);
        if (selection.length === 0) continue;
        setActiveClient(client);
        // 取消在写入前开始的读取，避免旧项目状态覆盖安装回执。
        await query.cancelQueries({ queryKey: integrationQueryKey });
        try {
          const response = await installIntegrations({ directory, items: selection });
          const receipt = response.data.data;
          const installed = selection.map(item => receipt.items.find(result => sameItem(item, result))
            ?? { ...item, outcome: 'UNCONFIRMED' as const });
          results.push(...installed);
          recordOutcomes(directory, installed);
          if (receipt.status?.directory?.path === directory) {
            status = receipt.status;
            // 安装回执在事件中收到，用接收时间标记保留的状态。
            setLastRead({ status, updatedAt: Date.now() });
            await query.cancelQueries({ queryKey: integrationQueryKey });
            const next = { ...response, data: { ...response.data, data: status } };
            if (selected) query.setQueryData(statusKey, next);
            if (directory === status.recordedDirectory?.path) query.setQueryData(integrationQueryKey, next);
          } else {
            void query.invalidateQueries({ queryKey: integrationQueryKey, exact: true });
          }
        } catch (error) {
          const uncertain = error instanceof ProblemError ? error.status >= 500 : !(error instanceof TransportError) || error.uncertain;
          if (uncertain) {
            recordOutcomes(directory, selection.map(item => ({ ...item, outcome: 'UNCONFIRMED' })));
            void query.invalidateQueries({ queryKey: integrationQueryKey, exact: true });
          } else {
            setBlockedCheck({ checkId, error });
            rejection = { type: 'check', title: error instanceof Error ? error.message : '无法开始安装', error: true };
          }
          break;
        }
      }
    } finally {
      queueRunning.current = false;
      setActiveClient(undefined);
    }
    const message = installationSummary(results, status);
    if (message) showToast({ kind: 'success', message });
    const failures = results.filter(item => item.outcome === 'FAILED');
    // 保留已经收到的明确失败。没有取得回执的请求只能重新检查。
    if (failures.length) setDialog({ type: 'failures', directory, items: failures });
    else if (rejection) setDialog(rejection);
  }

  let feedback;
  if (checking) {
    feedback = <><LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span className="sr-only">正在检查目录</span></>;
  } else if (directoryError) {
    feedback = <span id={directoryId + '-error'}>{directoryError.label}</span>;
  } else if (selected && currentCheck && !directory && !activeClient && (latest || read.isError)) {
    feedback = <span>无法检查</span>;
  }

  return <>
    <h2 className="section-title">AI 集成</h2>
    <div className="panel settings-panel integration-panel">
      <div className="integration-project">
        <div className="integration-directory-row" data-missing={!visibleDirectory || undefined}>
          {directoryEdit ? <label htmlFor={directoryId}>项目目录</label> : <span>项目目录</span>}
          {directoryEdit ? <form ref={directoryForm} className="integration-directory-controls"
            onSubmit={event => { event.preventDefault(); finishDirectory(true); }}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) finishDirectory(false);
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              cancelDirectory();
            }}>
            <Input id={directoryId} autoFocus value={directoryInput} maxLength={4096} className="integration-directory-path"
              disabled={!connected || Boolean(activeClient)} aria-invalid={directoryError !== undefined}
              aria-describedby={directoryError ? directoryId + '-error' : undefined}
              onChange={event => setDraft({ input: event.target.value, revision: ++revision.current })} />
            <Button type="button" variant="ghost" size="sm" onClick={cancelDirectory}>取消</Button>
            <Button type="submit" size="sm" disabled={!connected || Boolean(activeClient) || checking}>校验</Button>
          </form> : <div className="integration-directory-controls">
            <button ref={editDirectoryButton} type="button" className="integration-directory-path"
              aria-label={visibleDirectory ? '编辑项目目录 ' + shortSettingsPath(visibleDirectory) : '编辑项目目录'}
              disabled={!connected || !data || nativeSetup || Boolean(activeClient)} onClick={() => {
                setCopiedDirectory(undefined);
                setDirectoryEdit({ initialDraft: draft, initialSelection: selected });
              }}>
              <span>{visibleDirectory ? shortSettingsPath(visibleDirectory) : '设置目录'}</span>
            </button>
            {visibleDirectory && <button type="button" className="integration-directory-copy" aria-label="复制完整项目目录"
              onClick={() => void copyDirectory()}>
              <Copy size={16} aria-hidden="true" />
            </button>}
          </div>}
        </div>
        <div className="integration-project-meta">
          {nativeSetup && <div className="integration-source">
            <span>在 AI 客户端以 Node.js 24 的绝对路径为 stdio 命令，将 <code>local/dist/planloom-mcp.js</code> 的绝对路径设为唯一参数，
              再添加仓库 <code>skills/</code> 中的 Skill。</span>
          </div>}
          {data && !data.releaseVersion && !nativeSetup && <div className="integration-source">
            <span role="status" aria-label="安装来源">发行版未知</span>
            <button type="button" className="integration-text-action"
              disabled={!connected || read.isFetching || Boolean(activeClient)} aria-label="重新检查安装来源"
              onClick={() => void refresh()}>重新检查</button>
          </div>}
          <div className="integration-directory-feedback" role="status" data-error={Boolean(directoryError) || undefined}>
            {feedback}{!directoryEdit && copiedDirectory?.path === visibleDirectory && <span>{copiedDirectory.status}</span>}
          </div>
        </div>
      </div>
      <SettingsReadState read={{ ...read, data, dataUpdatedAt: confirmed ? read.dataUpdatedAt : lastRead?.updatedAt ?? 0,
        isPending: !data && read.isPending && !selected, isError: currentCheck && read.isError && (!directoryError || !data), refetch: refresh }}
        label="正在读取客户端安装状态" rows={4} lastRowHeight={79}
        failure={directoryError?.message ?? '无法读取客户端安装状态。'} stale />
      {data?.clients.map(client => {
        const rowItems = outcomes.filter(item => item.client === client.client);
        const selection = installationSelection(client, rowItems);
        return <ClientRow key={client.client} client={client} status={data} outcomes={rowItems} active={activeClient === client.client}
          canInstall={canInstall && selection.length > 0} install={() => void submit(selection)} show={setDialog} />;
      })}
    </div>
    {dialog?.type === 'failures' && <DesignAlert className="settings-surface" kind="error" title={dialog.items.length === 1
      ? clientNames[dialog.items[0].client] + ' 的 ' + kindLabel[dialog.items[0].kind] + ' 写入失败'
      : 'AI 集成安装失败'} objects={dialog.items.map(item => <li key={item.client + item.kind}>
        {clientNames[item.client]} · {kindLabel[item.kind]}<br />
        <code>{failurePath(item)}</code>
      </li>)} onClose={() => setDialog(undefined)} action={canInstall && dialog.directory === directory ? '重试' : undefined}
      confirm={() => void submit(dialog.items.map(({ client, kind }) => ({ client, kind })))} />}
    {dialog?.type === 'check' && <DesignAlert className="settings-surface" kind={dialog.error ? 'error' : 'warning'} title={dialog.title}
      objects={dialog.objects?.length ? dialog.objects.map(object => <li key={object}><code>{object}</code></li>) : undefined}
      onClose={() => setDialog(undefined)} action={connected && !activeClient ? '重新检查' : undefined}
      confirm={() => { setDialog(undefined); void refresh(); }} />}
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

function failurePath(item: IntegrationItemDTO) {
  if (item.client === 'CODEX') return item.kind === 'MCP' ? '.codex/config.toml' : '.agents/skills/';
  return item.kind === 'MCP' ? '.mcp.json' : '.claude/skills/';
}

function clientPresentation(client: IntegrationClientStatusVO, outcomes: IntegrationInstallItemVO[], status: IntegrationStatusVO) {
  const name = clientNames[client.client];
  const states = [client.mcp.state, client.skills.state];
  const failed = outcomes.filter(item => item.outcome === 'FAILED');
  if (failed.length && status.directory) return {
    kind: 'error', label: '部分失败', dialog: { type: 'failures', directory: status.directory.path, items: failed },
  } as const;
  if (outcomes.some(item => item.outcome === 'UNCONFIRMED')) return {
    kind: 'uncertain', label: '结果待核实', dialog: { type: 'check', title: name + ' 安装结果待核实' },
  } as const;
  const mcpConflicts = conflictsFor('MCP', client.mcp.conflict ? [client.mcp.conflict] : [], outcomes);
  const skillConflicts = conflictsFor('SKILL', client.skills.conflicts, outcomes);
  if (mcpConflicts.length || skillConflicts.length || states.includes('CONFLICT')) {
    const conflicts = [...mcpConflicts, ...skillConflicts];
    const objects = [...new Set(conflicts.map(item => item.name + ' → ' + item.existingTarget))];
    const title = conflicts.length === 1 ? (mcpConflicts.length ? 'MCP' : 'Skill') + ' 名称 ' + conflicts[0].name + ' 已被占用'
      : name + ' 有名称冲突';
    return { kind: 'conflict', label: '有冲突', dialog: { type: 'check', title, objects, error: true } } as const;
  }
  if (states.includes('UNKNOWN')) return {
    kind: 'warning', label: '无法确认', dialog: { type: 'check', title: name + ' 状态无法确认' },
  } as const;
  if (states.includes('WRITTEN_UNTRUSTED')) return {
    kind: 'warning', label: '待信任目录', dialog: {
      type: 'check', title: '在 Codex 中信任此目录', objects: status.directory ? [status.directory.displayPath] : [],
    },
  } as const;
  if (states.every(state => state === 'INSTALLED')) return { kind: 'success', label: '已安装', action: '重新安装' } as const;
  if (isPlanningIntegrationPartiallyInstalled(client)) {
    const updating = client.mcp.state === 'PARTIAL'
      || (client.skills.state === 'PARTIAL' && client.skills.installedCount === client.skills.expectedCount);
    return { kind: 'warning', label: partialIntegrationLabel, action: updating ? '重新安装' : '安装' } as const;
  }
  return { kind: 'missing', label: '未安装', action: '安装' } as const;
}

function conflictsFor(kind: IntegrationKind, conflicts: IntegrationConflictVO[], outcomes: IntegrationInstallItemVO[]) {
  const outcome = outcomes.find(item => item.kind === kind)?.conflict;
  if (!outcome || conflicts.some(conflict => conflict.name === outcome.name && conflict.existingTarget === outcome.existingTarget)) {
    return conflicts;
  }
  return [...conflicts, outcome];
}

function ClientRow({ client, status, outcomes, active, canInstall, install, show }: {
  client: IntegrationClientStatusVO;
  status: IntegrationStatusVO;
  outcomes: IntegrationInstallItemVO[];
  active: boolean;
  canInstall: boolean;
  install: () => void;
  show: (dialog: DialogState) => void;
}) {
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const actionButton = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLElement>(null);
  const name = clientNames[client.client];
  const unverified = client.compatibility === 'UNVERIFIED';
  const presentation = clientPresentation(client, outcomes, status);
  const dialog = 'dialog' in presentation ? presentation.dialog : undefined;
  const action = 'action' in presentation ? presentation.action
    : canInstall && presentation.kind === 'conflict' ? '安装'
    : canInstall && client.mcp.state === 'WRITTEN_UNTRUSTED' ? '重新安装'
    : undefined;
  const tone = presentation.kind === 'missing' ? 'missing'
    : unverified ? 'unverified'
    : presentation.kind === 'success' ? 'installed' : undefined;
  const details = <ClientDetails client={client} checkedAt={status.checkedAt} releaseVersion={status.releaseVersion}
    outcomes={outcomes} />;

  return <section ref={row} className="integration-client-row" aria-label={name} data-tone={tone} tabIndex={-1}>
    <div className="integration-client-content">
      <h3>{name}</h3>
      {presentation.kind === 'success' && !unverified && <Check size={15} className="integration-installed" aria-hidden="true" />}
      {dialog ? <button type="button" className="integration-issue" data-kind={presentation.kind}
        onClick={() => show(dialog)}>{presentation.label}</button>
        : <span className={presentation.kind === 'warning' ? 'integration-issue' : 'sr-only'}>{presentation.label}</span>}
      {unverified && <CompatibilityPopover title={name + ' 诊断'} focusNext={() => {
        const next = actionButton.current;
        if (next && !next.disabled) next.focus();
        else row.current?.focus();
      }}>{details}</CompatibilityPopover>}
    </div>
    <div className="integration-client-actions">
      {!unverified && <button type="button" className="integration-text-action"
        aria-label={'查看 ' + name + ' 集成诊断'} aria-haspopup="dialog" onClick={() => setDiagnosticsOpen(true)}>诊断</button>}
      {(action || active) && <Button ref={actionButton} type="button" size="sm" disabled={!canInstall}
        aria-label={active ? undefined : action + ' ' + name + ' 集成'} onClick={install}>
        {active && <LoaderCircle data-icon="inline-start" className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {active ? '安装中…' : action}
      </Button>}
    </div>
    <Dialog open={diagnosticsOpen} reading title={name + ' 集成诊断'} close={() => setDiagnosticsOpen(false)} className="settings-surface" design>
      <dl className="details-list settings-diagnostic-list">{details}</dl>
    </Dialog>
  </section>;
}

function CompatibilityPopover({ title, children, focusNext }: {
  title: string;
  children: ReactNode;
  focusNext: () => void;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  function cancelClose() {
    window.clearTimeout(closeTimer.current);
  }

  function openPopover() {
    cancelClose();
    setOpen(true);
  }

  function closeAfterPointerLeaves() {
    cancelClose();
    // 给指针跨越触发器和浮层之间的距离，进入浮层后取消关闭。
    closeTimer.current = window.setTimeout(() => {
      if (trigger.current?.matches(':focus-visible') || popup.current?.contains(document.activeElement)) return;
      setOpen(false);
    }, 180);
  }

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger ref={trigger} className="integration-compatibility"
      onPointerEnter={event => { if (event.pointerType !== 'touch') openPopover(); }}
      onPointerLeave={closeAfterPointerLeaves}
      onClick={event => { event.preventDefault(); openPopover(); }}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) openPopover(); }}
      onBlur={event => {
        if (!popup.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openPopover();
        }
        if (event.key !== 'Tab' || event.shiftKey || !open) return;
        const first = popup.current?.querySelector<HTMLButtonElement>('button:not(:disabled)');
        if (first) {
          event.preventDefault();
          first.focus();
        }
      }}>
      <TriangleAlert size={14} aria-hidden="true" /> 兼容性未验证
    </PopoverTrigger>
    <PopoverContent ref={popup} className="settings-surface integration-diagnostic-popover" align="start" sideOffset={6} collisionPadding={12}
      aria-labelledby={titleId}
      onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}
      onEscapeKeyDown={event => {
        event.preventDefault();
        if (popup.current?.contains(document.activeElement)) trigger.current?.focus();
        setOpen(false);
      }}
      onPointerEnter={cancelClose} onPointerLeave={closeAfterPointerLeaves}
      onBlur={event => {
        if (event.relatedTarget !== trigger.current && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const controls = event.currentTarget.querySelectorAll('button:not(:disabled)');
        if (event.shiftKey && event.target === controls[0]) {
          event.preventDefault();
          trigger.current?.focus();
        }
        if (!event.shiftKey && event.target === controls[controls.length - 1]) {
          event.preventDefault();
          focusNext();
          setOpen(false);
        }
      }}>
      <h3 id={titleId}>{title}</h3>
      <dl className="integration-diagnostic-readout">{children}</dl>
    </PopoverContent>
  </Popover>;
}

function ClientDetails({ client, checkedAt, releaseVersion, outcomes }: {
  client: IntegrationClientStatusVO; checkedAt: string; releaseVersion: IntegrationStatusVO['releaseVersion'];
  outcomes: IntegrationInstallItemVO[];
}) {
  const mcpText = { INSTALLED: '已注册', WRITTEN_UNTRUSTED: '已写入，目录尚未受信任', NOT_INSTALLED: '未注册',
    CONFLICT: '名称冲突', UNKNOWN: '无法确认', PARTIAL: '需更新' };
  const count = client.skills.installedCount;
  const skillCount = count === null ? '无法确认' : '已安装 ' + count + ' / ' + client.skills.expectedCount + ' 个';
  return <>
    <FieldRow label="最近检查"><time dateTime={checkedAt}>{checkTime.format(new Date(checkedAt))}</time></FieldRow>
    {releaseVersion && <FieldRow label="安装来源"><span className="tabular-nums">Planloom {releaseVersion}</span></FieldRow>}
    <FieldRow label="MCP">
      {mcpText[client.mcp.state]} · 项目级配置
      <ItemFeedback kind="MCP" reason={client.mcp.checkFailure} client={client} outcomes={outcomes} />
    </FieldRow>
    <FieldRow label="Skill">
      {skillCount}
      <ItemFeedback kind="SKILL" reason={client.skills.checkFailure} client={client} outcomes={outcomes} />
    </FieldRow>
    {client.programPath ? <SettingsPathRow label="程序路径" value={client.programPath} short />
      : <FieldRow label="程序路径">{programLabels[client.program]}</FieldRow>}
    {client.skills.directory && <SettingsPathRow label="Skill 目录" value={client.skills.directory} short />}
  </>;
}

function ItemFeedback({ kind, reason, client, outcomes }: {
  kind: IntegrationKind; reason?: IntegrationCheckFailureReason; client: IntegrationClientStatusVO; outcomes: IntegrationInstallItemVO[];
}) {
  const outcome = outcomes.find(item => item.kind === kind);
  const detail = outcome?.failure ? outcome.failure.detail ?? failureLabels[outcome.failure.code]
    : outcome?.outcome === 'UNCONFIRMED' ? '重新读取配置时未能确认安装结果。'
    : reason ? checkFailure(reason, client.client, client.program, kind)
    : kind === 'MCP' && client.client === 'CLAUDE_CODE' && client.mcp.state === 'INSTALLED'
      ? '在该项目打开新的 Claude Code 会话，并按提示批准 Planloom MCP。'
    : undefined;
  return detail && <p className="muted">{detail}</p>;
}
