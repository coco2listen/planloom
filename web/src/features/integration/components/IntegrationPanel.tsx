import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, CircleX, Info, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Input } from '../../../components/ui/input';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { useOnServiceRecovery } from '../../settings/api/health';
import type { LocalPath } from '../../setup/types/setup';
import { useMarkWelcomeDestinationSaved } from '../../setup/components/WelcomeDestinationLayout';
import { SettingsReadState } from '../../settings/components/SettingsReadState';
import { installIntegrations, integrationDirectoryQueryKey, integrationQueryKey, isPlanningIntegrationPartiallyInstalled, useGetIntegrationStatus } from '../api/integration';
import { integrationClientNames as clientNames, partialIntegrationLabel } from '../types/integration';
import type {
  IntegrationCheckFailureReason, IntegrationClient, IntegrationClientStatusVO, IntegrationConflictVO,
  IntegrationFailureCode, IntegrationInstallItemVO, IntegrationItemDTO, IntegrationKind, ProgramState,
} from '../types/integration';
import './IntegrationPanel.css';

const kinds: IntegrationKind[] = ['MCP', 'SKILL'];
const installItems = (client: IntegrationClient): IntegrationItemDTO[] => kinds.map(kind => ({ client, kind }));
const programLabels: Record<ProgramState, string> = {
  AVAILABLE: '可执行',
  NOT_INSTALLED: '程序未安装',
  PATH_INVALID: '程序路径已失效',
  UNKNOWN: '无法确认',
};
const failureLabels: Record<IntegrationFailureCode, string> = {
  PROGRAM_NOT_INSTALLED: '程序未安装。',
  PATH_INVALID: '程序路径已失效。',
  EXECUTION_FAILED: '执行失败。',
  TIMEOUT: '执行超时。',
  VERIFICATION_FAILED: '检查发现该项尚未安装。',
};
const checkTime = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const installerHelp = '请运行安装包内的「安装 AI 集成.command」。';

function checkFailure(reason: IntegrationCheckFailureReason, client: IntegrationClient, program: ProgramState) {
  return {
    INSTALLER_UNAVAILABLE: '无法运行共用安装器。' + installerHelp,
    PROGRAM_UNAVAILABLE: programLabels[program] + '。' + installerHelp,
    TIMEOUT: '读取 ' + clientNames[client] + ' 配置超时。',
    EXECUTION_FAILED: client === 'CODEX'
      ? '无法确认 Codex MCP 是否可用。请检查 Codex 中的 Planloom MCP 是否已启用。'
      : '无法执行 Claude Code 配置检查。',
    UNPARSEABLE_OUTPUT: '无法识别安装状态检查的结果。',
  }[reason];
}

export function IntegrationPanel({ connected }: { connected: boolean }) {
  const directoryId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [checkedInput, setCheckedInput] = useState<string>();
  const read = useGetIntegrationStatus(checkedInput);
  const query = useQueryClient();
  const markWelcomeDestinationSaved = useMarkWelcomeDestinationSaved();
  const [opened, setOpened] = useState<IntegrationClient[]>([]);
  const [results, setResults] = useState<IntegrationInstallItemVO[]>([]);
  const data = read.data?.data.data;
  const directoryInput = draft ?? data?.recordedDirectory?.path ?? '';
  const checked = checkedInput ?? data?.recordedDirectory?.path;
  const directory = directoryInput === checked ? data?.directory?.path : undefined;
  const directoryError = read.error instanceof ProblemError && read.error.problem.code.startsWith('INTEGRATION_DIRECTORY_')
    ? read.error.message : undefined;
  const install = useMutation({
    mutationFn: installIntegrations,
    onMutate: async () => { await query.cancelQueries({ queryKey: integrationQueryKey }); },
    onSuccess: response => {
      const installed = response.data.data;
      const next = { ...response, data: { ...response.data, data: installed.status } };
      query.setQueryData(integrationQueryKey, next);
      query.setQueryData(integrationDirectoryQueryKey(checkedInput), next);
      setResults(installed.items);
      if (installed.items.some(item => item.outcome === 'INSTALLED' || item.outcome === 'ALREADY_INSTALLED')) {
        markWelcomeDestinationSaved();
      }
      setOpened(current => [...new Set([
        ...current,
        ...installed.items.filter(item => ['CONFLICT', 'FAILED', 'UNCONFIRMED'].includes(item.outcome)).map(item => item.client),
      ])]);
    },
  });
  const busy = install.isPending || read.isFetching;
  const uncertain = isUncertainWrite(install.error);
  const canInstall = connected && directory !== undefined && !read.isError && !busy && !uncertain;
  function submit(items: IntegrationItemDTO[]) {
    if (canInstall && directory) install.mutate({ directory, items });
  }

  function checkDirectory() {
    if (!connected || busy || uncertain || !directoryInput) return;
    setResults([]);
    install.reset();
    if (directoryInput === checkedInput) void read.refetch();
    else setCheckedInput(directoryInput);
  }

  async function refresh() {
    const next = await read.refetch({ cancelRefetch: false });
    if (next.isSuccess) {
      setResults([]);
      install.reset();
    }
  }

  useOnServiceRecovery(() => { if (uncertain) void refresh(); });

  return <>
    <h2 className="section-title">AI 集成</h2>
    <div className="panel integration-panel" aria-busy={busy}>
      <form className="integration-group integration-project" onSubmit={event => {
        event.preventDefault();
        checkDirectory();
      }}>
        <label className="integration-label" htmlFor={directoryId}>项目目录</label>
        <div className="integration-project-input">
          <Input id={directoryId} value={directoryInput} placeholder="输入目录的绝对路径"
            maxLength={4096} disabled={!connected || install.isPending || uncertain}
            aria-invalid={directoryError !== undefined && directoryInput === checkedInput}
            onChange={event => {
              setDraft(event.target.value);
              setResults([]);
              install.reset();
            }} />
          <button type="submit" className="button-secondary"
            disabled={!connected || !directoryInput || busy || uncertain}>检查目录</button>
        </div>
        <p className="integration-footnote">MCP 与 Skill 安装到所选项目目录。更换目录后，旧项目中的文件会保留，请按需自行处理。</p>
        {directory && !read.isError && <p className="integration-footnote" role="status">目录可用 · {data?.directory?.displayPath}</p>}
      </form>
      {install.isError && <Notice tone="danger" alert>
        {install.error instanceof ProblemError ? install.error.message : '安装结果待核实。请重新检查实际状态。'}
        <button type="button" className="integration-link" disabled={busy} onClick={() => void refresh()}>重新检查</button>
      </Notice>}
      {results.length > 0 && <Notice tone={results.some(item => item.outcome === 'FAILED' || item.outcome === 'CONFLICT') ? 'warning' : 'info'}>
        <strong>安装结果</strong>
        <ul className="integration-results">{results.map(item => <li key={item.client + item.kind}>
          {clientNames[item.client]} {item.kind === 'SKILL' ? 'Skill' : 'MCP'} · {outcomeLabel(item,
            data?.clients.find(client => client.client === item.client)?.mcp.state === 'WRITTEN_UNTRUSTED')}
        </li>)}</ul>
      </Notice>}
      <SettingsReadState read={{ ...read, refetch: refresh }} label="正在读取客户端安装状态" rows={3} lastRowHeight={79}
        failure={directoryError ?? "无法读取客户端安装状态。"} stale="保留上次读取的客户端安装状态。" />
      {data && <>
        {directory && data.clients.some(client => client.mcp.state === 'WRITTEN_UNTRUSTED') &&
          <Notice tone="warning">Codex MCP 已写入，目录尚未受信任。请在该目录首次打开 Codex 时选择信任。</Notice>}
        {data.clients.map(client => <ClientRow key={client.client} data={client}
          checkedAt={data.checkedAt} open={opened.includes(client.client)}
          busy={busy} canInstall={canInstall} outcomes={results.filter(item => item.client === client.client)}
          toggle={() => setOpened(current => current.includes(client.client)
            ? current.filter(item => item !== client.client) : [...current, client.client])}
          show={() => setOpened(current => [...new Set([...current, client.client])])}
          install={() => submit(installItems(client.client))}
          refresh={() => void refresh()} />)}
        <div className="integration-group">
          <div className="integration-row">
            <span className="integration-label">安装范围</span>
            <span>两个客户端的 MCP 与 Skill</span>
            <button type="button" className="button-secondary" disabled={!canInstall}
              onClick={() => submit(data.clients.flatMap(({ client }) => installItems(client)))}>安装全部</button>
          </div>
          <p className="integration-footnote">也可运行安装包内的「安装 AI 集成.command」。</p>
        </div>
      </>}
    </div>
  </>;
}

function clientPresentation(data: IntegrationClientStatusVO, outcomes: IntegrationInstallItemVO[]) {
  const states = [data.mcp.state, data.skills.state];
  const failed = outcomes.filter(item => item.outcome === 'FAILED').length;
  if (outcomes.some(item => item.outcome === 'CONFLICT')) {
    return { text: '有冲突', tone: 'warning', verb: '处理冲突' };
  }
  if (outcomes.some(item => item.outcome === 'UNCONFIRMED')) {
    return { text: '结果待核实', tone: 'warning', verb: '重新检查' };
  }
  if (states.includes('CONFLICT')) return { text: '有冲突', tone: 'warning', verb: '处理冲突' };
  if (failed > 0) return {
    text: failed === 1 && (outcomes.length > 1 || states.includes('INSTALLED')) ? '部分安装失败' : '安装失败',
    tone: 'danger', verb: '重试',
  };
  if (states.includes('UNKNOWN')) {
    return { text: '状态无法确认', tone: 'neutral', verb: '重新检查' };
  }
  if (states.includes('WRITTEN_UNTRUSTED')) {
    return { text: '目录尚未受信任', tone: 'warning', verb: '重新检查' };
  }
  if (states.every(state => state === 'INSTALLED')) return { text: '已安装', tone: 'success', verb: '重新安装' };
  if (isPlanningIntegrationPartiallyInstalled(data)) {
    return { text: partialIntegrationLabel, tone: 'warning', verb: '安装' };
  }
  return { text: '未安装', tone: 'neutral', verb: '安装' };
}

function ClientRow({ data, checkedAt, open, busy, canInstall, outcomes, toggle, show, install, refresh }: {
  data: IntegrationClientStatusVO;
  checkedAt: string;
  open: boolean;
  busy: boolean;
  canInstall: boolean;
  outcomes: IntegrationInstallItemVO[];
  toggle: () => void;
  show: () => void;
  install: () => void;
  refresh: () => void;
}) {
  const detailsId = useId();
  const name = clientNames[data.client];
  const { text, tone, verb } = clientPresentation(data, outcomes);
  return <section className="integration-group" aria-label={name}>
    <div className="integration-row">
      <h3 className="integration-label">{name}</h3>
      <div className="integration-badges">
        <span className="integration-badge" data-tone={tone}>{text}</span>
        {data.compatibility === 'UNVERIFIED' && <span className="integration-badge" data-tone="warning">兼容性未验证</span>}
      </div>
      <div className="integration-actions">
        <button type="button" className="integration-disclosure" aria-expanded={open} aria-controls={detailsId} onClick={toggle}>
          {open ? '收起详情' : '查看详情'}<ChevronDown size={16} aria-hidden="true" />
        </button>
        <button type="button" className="button-secondary"
          disabled={verb === '处理冲突' || verb === '重新检查' ? busy : !canInstall} aria-label={verb + ' ' + name + ' 集成'}
          onClick={verb === '处理冲突' ? show : verb === '重新检查' ? refresh : install}>{verb}</button>
      </div>
    </div>
    {open && <ClientDetails id={detailsId} data={data} checkedAt={checkedAt} outcomes={outcomes} />}
  </section>;
}

function ClientDetails({ id, data, checkedAt, outcomes }: {
  id: string; data: IntegrationClientStatusVO; checkedAt: string; outcomes: IntegrationInstallItemVO[];
}) {
  const mcp = outcomes.find(item => item.kind === 'MCP');
  const skills = outcomes.find(item => item.kind === 'SKILL');
  const mcpText = { INSTALLED: '已注册', WRITTEN_UNTRUSTED: '已写入，目录尚未受信任', NOT_INSTALLED: '未注册', CONFLICT: '名称冲突', UNKNOWN: '无法确认', PARTIAL: '无法确认' };
  const mcpConflicts = mcp?.conflict ?? data.mcp.conflict;
  const skillConflicts = data.skills.conflicts.length ? data.skills.conflicts : skills?.conflict ? [skills.conflict] : [];
  const count = data.skills.installedCount;
  const skillCount = count === null ? '无法确认' : '已安装 ' + count + ' / ' + data.skills.expectedCount + ' 个';
  const hasProgramIssue = data.program === 'NOT_INSTALLED' || data.program === 'PATH_INVALID';
  return <dl id={id} className="integration-details">
    <Detail label="最近检查"><time dateTime={checkedAt}>{checkTime.format(new Date(checkedAt))}</time></Detail>
    <Detail label="MCP" notice={itemNotice('MCP', mcp, mcpConflicts ? [mcpConflicts] : [], data.mcp.checkFailure, data)}>
      {(mcp?.outcome === 'UNCONFIRMED' ? outcomeLabel(mcp) : mcpText[data.mcp.state]) + ' · 项目级配置'}
    </Detail>
    <Detail label="Skill" notice={itemNotice('SKILL', skills, skillConflicts, data.skills.checkFailure, data)}>
      {skills ? outcomeLabel(skills) + ' · ' : ''}{skillCount}
    </Detail>
    <Detail label="程序路径">{data.programPath ? <CopyPath value={data.programPath} label="程序路径" /> : programLabels[data.program]}
      {hasProgramIssue && data.programPath && <p className="muted">{programLabels[data.program]}。{installerHelp}</p>}
    </Detail>
    {data.skills.directory && <Detail label="Skill 目录"><CopyPath value={data.skills.directory} label="Skill 目录" /></Detail>}
  </dl>;
}

function Detail({ label, children, notice }: { label: string; children: ReactNode; notice?: ReactNode }) {
  return <div className="integration-detail">
    <dt className="integration-label">{label}</dt><dd>{children}</dd>
    {notice && <dd className="integration-detail-note">{notice}</dd>}
  </div>;
}

function CopyPath({ value, label }: { value: LocalPath; label: string }) {
  const [result, setResult] = useState('');
  return <div className="integration-copy">
    <span>{value.displayPath}</span>
    <button type="button" className="integration-link" aria-label={'复制' + label} onClick={async () => {
      try {
        await navigator.clipboard.writeText(value.path);
        setResult('已复制');
      } catch {
        setResult('复制失败');
      }
    }}>复制</button>
    {result && <span role="status">{result}</span>}
  </div>;
}

function outcomeLabel(item: IntegrationInstallItemVO, projectUntrusted?: boolean) {
  if (item.kind === 'MCP' && projectUntrusted && (item.outcome === 'INSTALLED' || item.outcome === 'ALREADY_INSTALLED')) {
    return '已写入';
  }
  return { INSTALLED: '安装成功', ALREADY_INSTALLED: '已安装', CONFLICT: '名称冲突', FAILED: '安装失败', UNCONFIRMED: '结果待核实' }[item.outcome];
}

function itemNotice(kind: IntegrationKind, outcome: IntegrationInstallItemVO | undefined, conflicts: IntegrationConflictVO[],
  reason: IntegrationCheckFailureReason | undefined, data: IntegrationClientStatusVO) {
  if (outcome?.outcome === 'UNCONFIRMED') return <Notice tone="warning">安装已执行，重新读取配置时未能确认结果。</Notice>;
  if (conflicts.length) {
    const location = kind === 'MCP' ? '客户端配置' : 'Skill 目录';
    return <Notice tone="warning">{conflicts.map(item =>
      <p key={item.name}>「{item.name}」指向 {item.existingTarget}。请在{location}中移除或改名后重试。</p>)}</Notice>;
  }
  if (outcome?.failure) {
    const { code, detail } = outcome.failure;
    const help = code === 'PATH_INVALID' || code === 'PROGRAM_NOT_INSTALLED' || code === 'EXECUTION_FAILED';
    return <Notice tone="danger">{detail ?? failureLabels[code]}{help && ' ' + installerHelp}</Notice>;
  }
  return reason && <Notice tone="info">{checkFailure(reason, data.client, data.program)}</Notice>;
}

function Notice({ tone, children, alert }: { tone: 'danger' | 'warning' | 'info'; children: ReactNode; alert?: boolean }) {
  const Icon = { danger: CircleX, warning: TriangleAlert, info: Info }[tone];
  return <div className="integration-notice" data-tone={tone} role={alert ? 'alert' : 'status'}>
    <Icon size={16} aria-hidden="true" /><div>{children}</div>
  </div>;
}
