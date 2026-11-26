import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type { UsagePage, UsageSummary } from '@cc-desk-tunnel/protocol';
import type { ProxyClient } from './client.ts';
import { IconButton } from './ui.tsx';
import { ModelBreakdown, TokenTrend, cacheHitRate, percent } from './UsageCharts.tsx';

const pageSize = 50;
const quotaNames: Record<string, string | undefined> = {
  five_hour: 'квота 5 часов',
  seven_day: 'Еженедельная квота',
  seven_day_opus: 'Еженедельная квота Опуса',
  seven_day_sonnet: 'Еженедельная квота Сонета',
  seven_day_oauth_apps: 'Применить еженедельную квоту',
  // Read from a long-lived token's replies, which do not name the models it counts.
  seven_day_overage_included: 'Еженедельный кредит по модели',
};
// The service names a per-model weekly window `seven_day:<model>`, as the account's plan reports it.
export const quotaName = (name: string) =>
  quotaNames[name] ??
  (name.startsWith('seven_day:') ? `${name.slice(10)} еженедельная квота` : undefined);
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
export const tokens = (value: number) =>
  value < 10000 ? value.toLocaleString('ru-RU') : compact.format(value);
export const dollars = (value: number) =>
  `$${value >= 100 ? value.toFixed(0) : value >= 1 ? value.toFixed(2) : value.toFixed(value >= 0.01 || value === 0 ? 2 : 4)}`;
export const seconds = (ms: number | null) =>
  ms == null ? '—' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
const total = (item: {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}) => item.inputTokens + item.outputTokens + item.cacheReadTokens + item.cacheCreationTokens;
const hour = 3600_000;
const presets = [
  ['today', 'сегодня'],
  ['24h', '24 часа'],
  ['7d', '7 дней'],
  ['30d', '30 дней'],
  ['custom', 'Настроить'],
] as const;
const measures = {
  costUsd: 'Эквивалентная плата',
  tokens: 'Token',
  requests: 'Количество запросов',
} as const;
type Measure = keyof typeof measures;
const localInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function UsagePanel({
  client,
  summary,
  initial,
  back,
}: {
  client: ProxyClient;
  summary: UsageSummary | null;
  initial: string;
  back: () => void;
}) {
  const [preset, setPreset] = useState(initial);
  const [customFrom, setCustomFrom] = useState(() => localInput(new Date(Date.now() - 24 * hour)));
  const [customTo, setCustomTo] = useState(() => localInput(new Date()));
  const [model, setModel] = useState('');
  const [measure, setMeasure] = useState<Measure>('costUsd');
  const [page, setPage] = useState<UsagePage | null>(null);
  // Which page of the records is shown, from the newest.
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const range = useMemo(() => {
    const now = loadedAt;
    const window = summary?.windows.find((item) => item.name === preset);
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const from = window
      ? Date.parse(window.startedAt)
      : preset === 'today'
        ? midnight.getTime()
        : preset === '24h'
          ? now - 24 * hour
          : preset === '7d'
            ? now - 7 * 24 * hour
            : preset === '30d'
              ? now - 30 * 24 * hour
              : new Date(customFrom).getTime() || now - 24 * hour;
    const to = preset === 'custom' ? new Date(customTo).getTime() || now : now;
    const span = Math.max(to - from, hour);
    return {
      from,
      to,
      bucketMinutes: span <= 6 * hour ? 30 : span <= 48 * hour ? 60 : 1440,
      bounded: preset === 'custom',
    };
  }, [preset, customFrom, customTo, summary, loadedAt]);
  // The range ends where it was last read, so records arriving meanwhile do not shift the pages; refreshing
  // moves the end.
  const load = useCallback(
    async (index: number) => {
      setLoading(true);
      setError(null);
      try {
        const result = await client.fetch({
          type: 'usage.query',
          from: new Date(range.from).toISOString(),
          to: new Date(range.to).toISOString(),
          ...(model && { model }),
          offset: index * pageSize,
          limit: pageSize,
          bucketMinutes: range.bucketMinutes,
          offsetMinutes: -new Date().getTimezoneOffset(),
        });
        setPage(result);
        setIndex(index);
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Прочитать не удалось.');
      } finally {
        setLoading(false);
      }
    },
    [client, range, model],
  );
  useEffect(() => {
    void load(0);
  }, [load]);
  // Empty buckets are drawn too, so the time axis stays even.
  const bars = useMemo(() => {
    const step = range.bucketMinutes * 60_000,
      offset = -new Date().getTimezoneOffset() * 60_000;
    const align = (time: number) => Math.floor((time + offset) / step) * step - offset;
    const values = new Map((page?.series ?? []).map((item) => [Date.parse(item.at), item]));
    const result = [];
    for (let at = align(range.from); at <= range.to && result.length < 400; at += step)
      result.push(
        values.get(at) ?? {
          at: new Date(at).toISOString(),
          requests: 0,
          tokens: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheCreationTokens: 0,
          costUsd: 0,
        },
      );
    return result;
  }, [page?.series, range]);
  const peak = Math.max(...bars.map((bar) => bar[measure]), 0);
  const format = (value: number) =>
    measure === 'costUsd'
      ? dollars(value)
      : measure === 'tokens'
        ? tokens(value)
        : value.toLocaleString('ru-RU');
  const bucketLabel = (at: string) =>
    new Date(at).toLocaleString(
      'ru-RU',
      range.bucketMinutes >= 1440
        ? { month: 'numeric', day: 'numeric' }
        : { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' },
    );
  const totals = page?.totals;
  const pages = Math.max(Math.ceil((totals?.requests ?? 0) / pageSize), 1);
  return (
    <section className="account-page" aria-label={'Журнал запросов'}>
      <header className="account-heading">
        <IconButton title={'Вернуться в аккаунт'} onClick={back}>
          <ArrowLeft />
        </IconButton>
        <h1>{'Журнал запросов'}</h1>
        <IconButton
          title={'Обновить журнал вызовов'}
          disabled={loading}
          onClick={() => setLoadedAt(Date.now())}
        >
          <RefreshCw className={loading ? 'spinning' : ''} />
        </IconButton>
      </header>
      <div className="account-body usage-body">
        <div className="usage-filters">
          <div className="segmented" role="group" aria-label={'временной диапазон'}>
            {[
              ...(summary?.windows
                .filter((window) => quotaName(window.name))
                .map(
                  (window) => [window.name, `Эта проблема ${quotaName(window.name)}`] as const,
                ) ?? []),
              ...presets,
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={preset === value}
                onClick={() => {
                  setPreset(value);
                  setLoadedAt(Date.now());
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label={'Модель'}
            value={model}
            onChange={(event) => setModel(event.target.value)}
          >
            <option value="">{'Все модели'}</option>
            {[...new Set([...(page?.models ?? []), ...(model ? [model] : [])])].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {preset === 'custom' && (
            <div className="usage-custom">
              <input
                type="datetime-local"
                aria-label={'время начала'}
                value={customFrom}
                max={customTo}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
              <span>{'чтобы'}</span>
              <input
                type="datetime-local"
                aria-label={'время окончания'}
                value={customTo}
                min={customFrom}
                onChange={(event) => setCustomTo(event.target.value)}
              />
            </div>
          )}
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="usage-tiles">
          <div>
            <span>{'Количество запросов'}</span>
            <strong>{totals ? totals.requests.toLocaleString('ru-RU') : '—'}</strong>
          </div>
          <div
            title={
              totals
                ? `Ввод ${totals.inputTokens.toLocaleString()}· Выход ${totals.outputTokens.toLocaleString()}· Чтение кэша ${totals.cacheReadTokens.toLocaleString()}· Запись кэша ${totals.cacheCreationTokens.toLocaleString()}`
                : undefined
            }
          >
            <span>{'Всего токенов'}</span>
            <strong>{totals ? tokens(total(totals)) : '—'}</strong>
            <small>
              {totals
                ? `Вход ${tokens(totals.inputTokens)}· Выход ${tokens(totals.outputTokens)}· Буфер ${tokens(totals.cacheReadTokens + totals.cacheCreationTokens)}`
                : ''}
            </small>
          </div>
          <div title={'кэшированное чтение ÷ (ввод + кэшированное чтение + кэшированная запись)'}>
            <span>{'Скорость попадания в кэш'}</span>
            <strong>{percent(totals ? cacheHitRate(totals) : null)}</strong>
            <small>{totals ? `Читать ${tokens(totals.cacheReadTokens)}` : ''}</small>
          </div>
          <div>
            <span>{'Эквивалент комиссии API'}</span>
            <strong>{totals ? dollars(totals.costUsd) : '—'}</strong>
            <small>
              {'Официальная оценка цены CLI на основе API, счета за отсутствие подписки.'}
            </small>
          </div>
          <div>
            <span>{'средняя задержка первого слова'}</span>
            <strong>{seconds(totals?.ttftMs ?? null)}</strong>
          </div>
          <div>
            <span>{'средняя выходная скорость'}</span>
            <strong>
              {totals?.outputPerSecond != null ? `${totals.outputPerSecond.toFixed(1)} tok/s` : '—'}
            </strong>
          </div>
        </div>
        <figure className="usage-chart">
          <figcaption>
            <span>
              {range.bucketMinutes >= 1440
                ? 'ежедневно'
                : range.bucketMinutes === 60
                  ? 'ежечасно'
                  : 'каждые 30 минут'}
              {measures[measure]}
            </span>
            <div className="segmented" role="group" aria-label={'Индикаторы графика'}>
              {(Object.keys(measures) as Measure[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={measure === key}
                  onClick={() => setMeasure(key)}
                >
                  {measures[key]}
                </button>
              ))}
            </div>
          </figcaption>
          <div className="usage-plot" onMouseLeave={() => setHover(null)}>
            <span className="usage-peak">{peak ? format(peak) : ''}</span>
            <div className="usage-bars">
              {bars.map((bar, index) => (
                <div
                  key={bar.at}
                  className={hover === index ? 'hovered' : ''}
                  onMouseEnter={() => setHover(index)}
                >
                  <i
                    style={{
                      height:
                        peak && bar[measure] ? `max(2px, ${(bar[measure] / peak) * 100}%)` : 0,
                    }}
                  />
                </div>
              ))}
            </div>
            {hover !== null && bars[hover] && (
              <div
                className="usage-tip"
                role="tooltip"
                style={
                  hover < bars.length / 2
                    ? { left: `${(hover / bars.length) * 100}%` }
                    : { right: `${(1 - (hover + 1) / bars.length) * 100}%` }
                }
              >
                <strong>{bucketLabel(bars[hover].at)}</strong>
                <span>
                  {bars[hover].requests.toLocaleString('ru-RU')}
                  {' запросы'}
                </span>
                <span>{tokens(bars[hover].tokens)} tokens</span>
                <span>{dollars(bars[hover].costUsd)}</span>
              </div>
            )}
          </div>
          <div className="usage-axis">
            <span>{bars[0] && bucketLabel(bars[0].at)}</span>
            <span>{bars.length > 1 && bucketLabel(bars.at(-1)!.at)}</span>
          </div>
        </figure>
        <TokenTrend buckets={bars} label={bucketLabel} format={tokens} />
        {page && page.byModel.length > 0 && (
          <ModelBreakdown models={page.byModel} tokens={tokens} dollars={dollars} />
        )}
        <div className="usage-table usage-log">
          <h2 className="usage-section">{'запись звонка'}</h2>
          <table>
            <thead>
              <tr>
                <th>{'время'}</th>
                <th>{'Сессия'}</th>
                <th>{'Модель'}</th>
                <th>{'ввод'}</th>
                <th>{'вывод'}</th>
                <th>{'чтение кэша'}</th>
                <th>{'кэш записывает'}</th>
                <th>{'Эквивалентная плата'}</th>
                <th>{'начальное слово'}</th>
                <th>{'общее время'}</th>
                <th>{'скорость'}</th>
              </tr>
            </thead>
            <tbody>
              {page?.rows.map((row) => {
                const streaming =
                  row.ttftMs != null && row.durationMs > row.ttftMs
                    ? row.durationMs - row.ttftMs
                    : null;
                return (
                  <tr key={row.id}>
                    <td>
                      {new Date(row.at).toLocaleString('ru-RU', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td title={row.sessionTitle ?? row.sessionId ?? undefined}>
                      {row.sessionTitle ?? (row.source && row.source !== 'sdk' ? row.source : '—')}
                    </td>
                    <td>{row.model}</td>
                    <td>{row.inputTokens.toLocaleString()}</td>
                    <td>{row.outputTokens.toLocaleString()}</td>
                    <td>{row.cacheReadTokens.toLocaleString()}</td>
                    <td>{row.cacheCreationTokens.toLocaleString()}</td>
                    <td>{dollars(row.costUsd)}</td>
                    <td>{seconds(row.ttftMs)}</td>
                    <td>{seconds(row.durationMs)}</td>
                    <td>
                      {streaming
                        ? `${(row.outputTokens / (streaming / 1000)).toFixed(1)} tok/s`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {page && !page.rows.length && (
            <p className="muted">{'В этой области нет записей вызовов.'}</p>
          )}
          {page && pages > 1 && (
            <nav className="usage-pager" aria-label={'Перелистывание страницы записи разговора'}>
              <IconButton
                title={'Предыдущая страница'}
                disabled={loading || index === 0}
                onClick={() => {
                  void load(index - 1);
                }}
              >
                <ChevronLeft />
              </IconButton>
              <label>
                {'Нет.'}
                <input
                  key={index}
                  aria-label={'Номер страницы'}
                  inputMode="numeric"
                  defaultValue={index + 1}
                  disabled={loading}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    const wanted = Math.round(Number(event.currentTarget.value));
                    if (wanted >= 1 && wanted <= pages) void load(wanted - 1);
                    else event.currentTarget.value = String(index + 1);
                  }}
                  onBlur={(event) => {
                    event.currentTarget.value = String(index + 1);
                  }}
                />
                / {pages}
                {' страница'}
              </label>
              <IconButton
                title={'Следующая страница'}
                disabled={loading || !page.hasMore}
                onClick={() => {
                  void load(index + 1);
                }}
              >
                <ChevronRight />
              </IconButton>
              <span>
                {'всего '}
                {totals!.requests.toLocaleString('ru-RU')}
                {' полоски, на страницу '}
                {pageSize}
                {' Статья'}
              </span>
            </nav>
          )}
        </div>
        {summary && (
          <p className="account-updated">
            {'сохранение записи звонков '}
            {summary.retentionDays}
            {' день'}
            {summary.firstRecordAt
              ? `, самый ранний: ${new Date(summary.firstRecordAt).toLocaleString('ru-RU')}`
              : ''}
            。
          </p>
        )}
      </div>
    </section>
  );
}
