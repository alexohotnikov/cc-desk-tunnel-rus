import { ChevronRight } from 'lucide-react';
import type { AccountQuota } from '@cc-desk-tunnel/protocol';
import { quotaFigures } from './quota.ts';
import './quota-summary.css';

const tone = (used: number) => (used >= 90 ? 'danger' : used >= 70 ? 'warn' : '');
export function QuotaSummary({
  quota,
  connected,
  emptyMessage = 'Квота еще не получена',
  onOpen,
}: {
  quota: AccountQuota | null;
  connected: boolean;
  emptyMessage?: string;
  onOpen: () => void;
}) {
  const figures = quotaFigures(quota?.rateLimits);
  const unavailable = quota?.rateLimits?.available === false;
  return (
    <div className="sidebar-quota">
      <button
        type="button"
        className="quota-summary"
        aria-label={'Просмотр использования подписки'}
        onClick={onOpen}
      >
        <span className="quota-summary-heading">
          {'Лимит использован'}
          <ChevronRight aria-hidden="true" />
        </span>
        <span className="quota-summary-values">
          {figures.length
            ? figures.map((figure, index) => (
                <span key={figure.label} className={tone(figure.used)}>
                  {index > 0 && <span className="quota-separator">·</span>}
                  {figure.label} {figure.used}%
                </span>
              ))
            : unavailable
              ? 'Кредит на подписку не предоставлен'
              : emptyMessage}
        </span>
        {!connected && figures.length > 0 && (
          <span className="quota-summary-offline">{'Отключено · Последние чтения'}</span>
        )}
      </button>
    </div>
  );
}
