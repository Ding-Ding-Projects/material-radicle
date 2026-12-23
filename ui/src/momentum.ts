// The Momentum focus aid: after an action that has an obvious follow up, offer it.
import { settings } from './settings';
import { t } from './i18n';
import { toast } from './ui';

export interface NextStep { key: string; href: string }

const repoTab = (rid: unknown, tab: string) => (typeof rid === 'string' && rid ? `#/repo/${encodeURIComponent(rid)}/${tab}` : '#/repos');

export function nextStep(op: { op: string; rid?: unknown }): NextStep | null {
  switch (op.op) {
    case 'git-stage': return { key: 'next.stage', href: '#/git' };
    case 'git-commit': return { key: 'next.commit', href: '#/git' };
    case 'git-push': return { key: 'next.push', href: '#/repos' };
    case 'seed': return { key: 'next.seed', href: repoTab(op.rid, 'source') };
    case 'clone': return { key: 'next.clone', href: '#/git' };
    case 'node-start': return { key: 'next.node', href: '#/nodes' };
    case 'issue-open': return { key: 'next.issue', href: repoTab(op.rid, 'issues') };
    default: return null;
  }
}

export function offerNext(op: { op: string; rid?: unknown }): void {
  if (!settings.effective().adhd.momentum) return;
  const next = nextStep(op);
  if (next) toast(t(next.key), { action: t('action.open'), onAction: () => { location.hash = next.href; }, timeout: 10000 });
}
