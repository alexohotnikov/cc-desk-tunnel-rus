import type { ServerMessage } from '@cc-desk-tunnel/protocol';
import { cacheHitRate, percent } from './UsageCharts.tsx';
import { dollars, seconds, tokens } from './UsagePanel.tsx';

export type SessionStats = Extract<ServerMessage, { type: 'session.stats' }>;

// One figure of a session, in the same shape as a turn's. The bar has two parts, each opening its own card:
// `session` holds the figures about the work, `tokens` the ones about what it used.
export type SessionField = {
  key: string;
  group: 'session' | 'tokens';
  label: string;
  summary: boolean;
  value: (stats: SessionStats) => string | null;
  short?: (stats: SessionStats) => string;
};

const total = (stats: SessionStats) =>
  stats.inputTokens + stats.outputTokens + stats.cacheReadTokens + stats.cacheCreationTokens;
const count = (value: number) => `${value.toLocaleString('ru-RU')} tok`;

export const sessionFields: SessionField[] = [
  {
    key: 'turns',
    group: 'session',
    label: 'Количество раундов',
    summary: true,
    // Requests from before the log named their prompts count as steps but belong to no turn.
    value: (stats) => (stats.turns ? `${stats.turns} колесо` : null),
    short: (stats) => `${stats.turns} колесо`,
  },
  {
    key: 'steps',
    group: 'session',
    label: 'количество шагов',
    summary: true,
    value: (stats) => `${stats.requests} шаги`,
    short: (stats) => `${stats.requests} шаги`,
  },
  {
    key: 'speed',
    group: 'session',
    label: 'средняя скорость',
    summary: true,
    value: (stats) =>
      stats.outputPerSecond == null ? null : `${stats.outputPerSecond.toFixed(1)} tok/s`,
    short: (stats) => `Среднее значение ${Math.round(stats.outputPerSecond!)} ток/с`,
  },
  {
    key: 'ttft',
    group: 'session',
    label: 'Среднее первое слово',
    summary: false,
    value: (stats) => (stats.ttftMs == null ? null : seconds(stats.ttftMs)),
    short: (stats) => `Начальный ${seconds(stats.ttftMs!)}`,
  },
  {
    key: 'modelTime',
    group: 'session',
    label: 'Модельное время',
    summary: false,
    value: (stats) => seconds(stats.modelMs),
    short: (stats) => `Модель ${seconds(stats.modelMs)}`,
  },
  {
    key: 'tokens',
    group: 'tokens',
    label: 'Общая дозировка',
    summary: true,
    value: (stats) => count(total(stats)),
    short: (stats) => `${tokens(total(stats))} tok`,
  },
  {
    key: 'cacheHit',
    group: 'tokens',
    label: 'попадание в кэш',
    summary: true,
    value: (stats) => (total(stats) ? percent(cacheHitRate(stats)) : null),
    short: (stats) => `Попадание в кэш ${percent(cacheHitRate(stats))}`,
  },
  {
    key: 'input',
    group: 'tokens',
    label: 'Ввод не кэшируется',
    summary: false,
    value: (stats) => count(stats.inputTokens),
  },
  {
    key: 'cacheRead',
    group: 'tokens',
    label: 'чтение кэша',
    summary: false,
    value: (stats) => count(stats.cacheReadTokens),
  },
  {
    key: 'cacheWrite',
    group: 'tokens',
    label: 'кэш записывает',
    summary: false,
    value: (stats) => count(stats.cacheCreationTokens),
  },
  {
    key: 'output',
    group: 'tokens',
    label: 'вывод',
    summary: false,
    value: (stats) => count(stats.outputTokens),
  },
  {
    key: 'cost',
    group: 'tokens',
    label: 'Эквивалентная плата',
    summary: false,
    // The official CLI's API-price estimate, not a subscription bill.
    value: (stats) =>
      stats.requests ? `${dollars(stats.costUsd)}(оценка на основе цены API)` : null,
    short: (stats) => `Эквивалент ${dollars(stats.costUsd)}`,
  },
];

// `chosen` holds only the switches the user has flipped, by key.
export const inBar = (field: SessionField, chosen: Record<string, boolean>) =>
  chosen[field.key] ?? field.summary;

// What one part of the bar says: the group's figures switched on that have a value.
export const barText = (
  group: SessionField['group'],
  stats: SessionStats,
  chosen: Record<string, boolean>,
) =>
  sessionFields
    .filter((field) => field.group === group && inBar(field, chosen) && field.value(stats) != null)
    .map((field) => field.short?.(stats) ?? `${field.label} ${field.value(stats)}`)
    .join(' · ');

// A made-up session for the settings to preview the bar with.
export const sampleSession: SessionStats = {
  type: 'session.stats',
  requestId: '00000000-0000-4000-8000-000000000000',
  sessionId: '00000000-0000-4000-8000-000000000001',
  turns: 12,
  requests: 38,
  inputTokens: 210,
  outputTokens: 31400,
  cacheReadTokens: 1_240_000,
  cacheCreationTokens: 96_000,
  modelMs: 412_000,
  ttftMs: 1100,
  outputPerSecond: 96.4,
  costUsd: 4.82,
  firstRecordAt: null,
};
