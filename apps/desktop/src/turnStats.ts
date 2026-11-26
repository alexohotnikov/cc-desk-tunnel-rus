import type { TurnStats } from '@cc-desk-tunnel/protocol';
import { cacheHitRate, percent } from './UsageCharts.tsx';
import { seconds, tokens } from './UsagePanel.tsx';

// One figure of a turn. The detail list shows every field that has a value; the summary line only the ones
// switched on in the settings, which start as `summary`. A new figure is one more entry here.
export type StatField = {
  key: string;
  label: string;
  summary: boolean;
  // Null when the turn has no such figure.
  value: (stats: TurnStats) => string | null;
  // A shorter wording for the summary line; by default the label and the value.
  short?: (stats: TurnStats) => string;
};

const total = (stats: TurnStats) =>
  stats.inputTokens + stats.outputTokens + stats.cacheReadTokens + stats.cacheCreationTokens;
const count = (value: number) => `${value.toLocaleString('ru-RU')} tok`;

export const statFields: StatField[] = [
  {
    key: 'tokens',
    label: 'Расход токенов',
    summary: true,
    value: (stats) => count(total(stats)),
    short: (stats) => `${tokens(total(stats))} tok`,
  },
  {
    key: 'ttft',
    label: 'Среднее первое слово',
    summary: true,
    value: (stats) => (stats.ttftMs == null ? null : seconds(stats.ttftMs)),
  },
  {
    key: 'speed',
    label: 'средняя скорость',
    summary: true,
    value: (stats) =>
      stats.outputPerSecond == null ? null : `${stats.outputPerSecond.toFixed(1)} tok/s`,
    short: (stats) => `Среднее значение ${Math.round(stats.outputPerSecond!)} ток/с`,
  },
  {
    key: 'modelTime',
    label: 'Модельное время',
    summary: false,
    value: (stats) => seconds(stats.modelMs),
  },
  {
    key: 'requests',
    label: 'запрос модели',
    summary: false,
    value: (stats) => `${stats.requests} раз`,
  },
  { key: 'input', label: 'ввод', summary: false, value: (stats) => count(stats.inputTokens) },
  { key: 'output', label: 'вывод', summary: false, value: (stats) => count(stats.outputTokens) },
  {
    key: 'cacheRead',
    label: 'чтение кэша',
    summary: false,
    value: (stats) => count(stats.cacheReadTokens),
  },
  {
    key: 'cacheWrite',
    label: 'кэш записывает',
    summary: false,
    value: (stats) => count(stats.cacheCreationTokens),
  },
  {
    key: 'cacheHit',
    label: 'попадание в кэш',
    summary: false,
    value: (stats) => (total(stats) ? percent(cacheHitRate(stats)) : null),
  },
];

// `chosen` holds only the switches the user has flipped, by key.
export const inSummary = (field: StatField, chosen: Record<string, boolean>) =>
  chosen[field.key] ?? field.summary;

// The summary line: the fields switched on that have a value, short wording where a field has one.
export const summaryText = (stats: TurnStats, chosen: Record<string, boolean>) =>
  statFields
    .filter((field) => inSummary(field, chosen) && field.value(stats) != null)
    .map((field) => field.short?.(stats) ?? `${field.label} ${field.value(stats)}`)
    .join(' · ');

// A made-up turn for the settings to preview the line with.
export const sampleStats: TurnStats = {
  type: 'turn.stats',
  requests: 2,
  inputTokens: 12,
  outputTokens: 2700,
  cacheReadTokens: 36567,
  cacheCreationTokens: 9259,
  modelMs: 28200,
  ttftMs: 952,
  outputPerSecond: 99.3,
  partial: false,
};
