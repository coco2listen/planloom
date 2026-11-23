import { Link } from '@tanstack/react-router';
import { Check, ChevronRight, ExclamationMark, Globe, X } from 'lucide-react';
import { integrationClientNames, type IntegrationClientStatusVO, type IntegrationStatusVO } from '../../integration/types/integration';
import type { BusinessDaySettingsVO } from '../../settings/types/settings';
import { welcomeDestinations } from '../types/setup';

type ClientMark = 'installed' | 'missing' | 'attention';

const markLabels: Record<ClientMark, string> = { installed: '已安装', missing: '未安装', attention: '需处理' };
const markIcons = {
  installed: <Check size={14} strokeWidth={2.6} />,
  missing: <X size={14} strokeWidth={2.6} />,
  attention: <ExclamationMark size={14} strokeWidth={3} />,
};

// 按首次引导确认的优先级推导单个客户端的安装标记：异常优先，其次 MCP 与 Skill 同时就绪，最后才算未安装
function clientMark(client: IntegrationClientStatusVO): ClientMark {
  if (client.program === 'PATH_INVALID' || client.program === 'UNKNOWN') return 'attention';
  const states = [client.mcp.state, client.skills.state];
  if (states.some(state => state === 'CONFLICT' || state === 'WRITTEN_UNTRUSTED' || state === 'UNKNOWN' || state === 'PARTIAL')) {
    return 'attention';
  }
  if (states.every(state => state === 'INSTALLED')) return 'installed';
  if (client.program === 'NOT_INSTALLED' || states.every(state => state === 'NOT_INSTALLED')) return 'missing';
  return 'attention';
}

export function BusinessDaySummary({ business }: { business: Pick<BusinessDaySettingsVO['current'], 'zoneId' | 'boundaryTime'> }) {
  const city = business.zoneId.split('/').at(-1)!.replaceAll('_', ' ');
  return <Link {...welcomeDestinations['business-day'].destination} className="welcome-summary" title={business.zoneId}
    aria-label={`业务日期：${business.zoneId}，${business.boundaryTime} 换日`}>
    <Globe size={15} aria-hidden="true" />
    <span>{city} · {business.boundaryTime} 换日</span>
    <ChevronRight className="welcome-summary-chevron" size={15} aria-hidden="true" />
  </Link>;
}

export function IntegrationSummary({ status }: { status: IntegrationStatusVO }) {
  const clients = status.clients.map(client => ({ name: integrationClientNames[client.client], mark: clientMark(client) }));
  return <Link {...welcomeDestinations.ai.destination} className="welcome-summary welcome-summary-clients"
    aria-label={'AI 集成：' + clients.map(client => client.name + ' ' + markLabels[client.mark]).join('，')}>
    {clients.map(client => <span key={client.name} className="welcome-client" data-mark={client.mark} title={markLabels[client.mark]}>
      <span className="welcome-client-mark" aria-hidden="true">{markIcons[client.mark]}</span>
      {client.name}
    </span>)}
    <ChevronRight className="welcome-summary-chevron" size={15} aria-hidden="true" />
  </Link>;
}
