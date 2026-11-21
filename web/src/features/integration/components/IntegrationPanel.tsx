import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { useOnServiceRecovery, useServiceUnavailable } from '../../settings/api/health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, CircleX, Info, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { ProblemError } from '../../../lib/http';
import type { LocalPath } from '../../setup/types/setup';
import { installIntegrations, integrationQueryKey, useGetIntegrationStatus } from '../api/integration';
import type {
  IntegrationCheckFailureReason, IntegrationClient, IntegrationClientStatusVO, IntegrationConflictVO,
  IntegrationFailureCode, IntegrationInstallItemVO, IntegrationItemDTO, IntegrationKind, ProgramState,
} from '../types/integration';
import './IntegrationPanel.css';

const clientNames: Record<IntegrationClient, string> = { CODEX: 'Codex', CLAUDE_CODE: 'Claude Code' };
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

export function IntegrationPanel() {
  const read = useGetIntegrationStatus();
  const disconnected = useServiceUnavailable();
  const query = useQueryClient();
  const [opened, setOpened] = useState<IntegrationClient[]>([]);
  const [results, setResults] = useState<IntegrationInstallItemVO[]>([]);
  const data = read.data?.data.data;
  const install = useMutation({
    mutationFn: installIntegrations,
    onMutate: async () => { await query.cancelQueries({ queryKey: integrationQueryKey }); },
    onSuccess: response => {
      const installed = response.data.data;
      query.setQueryData(integrationQueryKey, { ...response, data: { ...response.data, data: installed.status } });
      setResults(installed.items);
      setOpened(current => [...new Set([
        ...current,
        ...installed.items.filter(item => ['CONFLICT', 'FAILED', 'UNCONFIRMED'].includes(item.outcome)).map(item => item.client),
      ])]);
    },
  });
  const busy = install.isPending || read.isFetching;
  const writeBlocked = busy || disconnected || read.isError || isUncertainWrite(install.error);
  async function refresh() {
    const next = await read.refetch({ cancelRefetch: false });
    if (next.isSuccess) {
      setResults([]);
      install.reset();
    }
  }

  useOnServiceRecovery(() => { if (isUncertainWrite(install.error)) void refresh(); });

  return <>
    <h2 className="section-title">AI 集成</h2>
    <ConnectionReadStatus time={read.dataUpdatedAt} />
    <div className="panel integration-panel" aria-busy={busy}>
      {install.isError && <Notice tone="danger" alert>
        {install.error instanceof ProblemError ? install.error.message : '安装结果待核实。请重新检查实际状态。'}
        <button type="button" className="integration-link" disabled={busy} onClick={() => void refresh()}>重新检查</button>
      </Notice>}
      {results.length > 0 && <Notice tone={results.some(item => item.outcome === 'FAILED' || item.outcome === 'CONFLICT') ? 'warning' : 'info'}>
        <strong>安装结果</strong>
        <ul className="integration-results">{results.map(item => <li key={item.client + item.kind}>
          {clientNames[item.client]} {item.kind === 'SKILL' ? 'Skill' : 'MCP'} · {outcomeLabel(item)}
        </li>)}</ul>
      </Notice>}
      {read.isPending && !data && <div className="integration-skeleton" role="status" aria-label="正在读取客户端安装状态">
        <div><span /><span /></div><div><span /><span /></div><div><span /><span /></div>
      </div>}
      {read.isError && <Notice tone="danger" alert>
        无法读取客户端安装状态。
        <button type="button" className="integration-link" disabled={busy} onClick={() => void refresh()}>重试</button>
      </Notice>}
      {data && <>
        {data.clients.map(client => <ClientRow key={client.client} data={client}
          checkedAt={data.checkedAt} open={opened.includes(client.client)}
          busy={writeBlocked} outcomes={results.filter(item => item.client === client.client)}
          toggle={() => setOpened(current => current.includes(client.client)
            ? current.filter(item => item !== client.client) : [...current, client.client])}
          show={() => setOpened(current => [...new Set([...current, client.client])])}
          install={() => install.mutate({ items: installItems(client.client) })}
          refresh={() => void refresh()} />)}
        <div className="integration-group">
          <div className="integration-row">
            <span className="integration-label">安装范围</span>
            <span>两个客户端的 MCP 与 Skill</span>
            <button type="button" className="button-secondary" disabled={writeBlocked}
              onClick={() => install.mutate({ items: data.clients.flatMap(({ client }) => installItems(client)) })}>安装全部</button>
          </div>
          <p className="integration-footnote">安装到用户级配置，跳过指向其他程序的同名项。也可运行安装包内的「安装 AI 集成.command」。</p>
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
  if (states.every(state => state === 'INSTALLED')) return { text: '已安装', tone: 'success', verb: '重新安装' };
  if (states.some(state => state === 'INSTALLED' || state === 'PARTIAL')) {
    return { text: '部分安装', tone: 'warning', verb: '安装' };
  }
  return { text: '未安装', tone: 'neutral', verb: '安装' };
}

function ClientRow({ data, checkedAt, open, busy, outcomes, toggle, show, install, refresh }: {
  data: IntegrationClientStatusVO;
  checkedAt: string;
  open: boolean;
  busy: boolean;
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
        <button type="button" className="button-secondary" disabled={busy} aria-label={verb + ' ' + name + ' 集成'}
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
  const mcpText = { INSTALLED: '已注册', NOT_INSTALLED: '未注册', CONFLICT: '名称冲突', UNKNOWN: '无法确认', PARTIAL: '无法确认' };
  const mcpConflicts = mcp?.conflict ?? data.mcp.conflict;
  const skillConflicts = data.skills.conflicts.length ? data.skills.conflicts : skills?.conflict ? [skills.conflict] : [];
  const count = data.skills.installedCount;
  const skillCount = count === null ? '无法确认' : '已安装 ' + count + ' / ' + data.skills.expectedCount + ' 个';
  const hasProgramIssue = data.program === 'NOT_INSTALLED' || data.program === 'PATH_INVALID';
  return <dl id={id} className="integration-details">
    <Detail label="最近检查"><time dateTime={checkedAt}>{checkTime.format(new Date(checkedAt))}</time></Detail>
    <Detail label="MCP" notice={itemNotice('MCP', mcp, mcpConflicts ? [mcpConflicts] : [], data.mcp.checkFailure, data)}>
      {(mcp ? outcomeLabel(mcp) : mcpText[data.mcp.state]) + ' · 用户级配置'}
    </Detail>
    <Detail label="Skill" notice={itemNotice('SKILL', skills, skillConflicts, data.skills.checkFailure, data)}>
      {skills ? outcomeLabel(skills) + ' · ' : ''}{skillCount}
    </Detail>
    <Detail label="程序路径">{data.programPath ? <CopyPath value={data.programPath} label="程序路径" /> : programLabels[data.program]}
      {hasProgramIssue && data.programPath && <p className="muted">{programLabels[data.program]}。{installerHelp}</p>}
    </Detail>
    <Detail label="Skill 目录"><CopyPath value={data.skills.directory} label="Skill 目录" /></Detail>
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

function outcomeLabel(item: IntegrationInstallItemVO) {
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
