import type { TranscriptItem, Work } from './transcript.ts';

type Tool = Extract<TranscriptItem, { kind: 'tool' }>;
export type Category = 'command' | 'edit' | 'read' | 'search' | 'web' | 'agent' | 'other';

const categories: Record<string, Category> = {
  Bash: 'command',
  PowerShell: 'command',
  Edit: 'edit',
  MultiEdit: 'edit',
  Write: 'edit',
  NotebookEdit: 'edit',
  Read: 'read',
  Grep: 'search',
  Glob: 'search',
  WebFetch: 'web',
  WebSearch: 'web',
  Agent: 'agent',
  Task: 'agent',
};
// [while running, once done, group phrase while running, group phrase once done]
const words: Record<Category, [string, string, string, (count: number) => string]> = {
  command: [
    'Выполнение',
    'Выполнено',
    'Выполнение команды',
    (count) => `Команд выполнено: ${count}`,
  ],
  edit: [
    'Правка',
    'Отредактировано',
    'Редактирование файла',
    (count) => `Файлов изменено: ${count}`,
  ],
  read: ['Чтение', 'Прочитано', 'Чтение файла', (count) => `Файлов прочитано: ${count}`],
  search: ['Поиск', 'Поиск завершён', 'Поиск', (count) => `Поисковых запросов: ${count}`],
  web: [
    'Поиск в интернете',
    'Поиск в интернете завершён',
    'Поиск страниц',
    (count) => `Страниц найдено: ${count}`,
  ],
  agent: [
    'Подзадача',
    'Подзадача завершена',
    'Выполнение подзадачи',
    (count) => `Подзадач выполнено: ${count}`,
  ],
  other: ['Вызов', 'Вызвано', 'Вызов инструмента', (count) => `Инструментов вызвано: ${count}`],
};
const outcomes: Partial<Record<Tool['state'], string>> = {
  approval: 'Ожидает подтверждения',
  denied: 'Отклонено',
  cancelled: 'Отменено',
  failed: 'Ошибка',
  unknown: 'Результат неизвестен',
};

function fields(input: string): Record<string, unknown> {
  try {
    const value = JSON.parse(input);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const lineCount = (value: unknown) => (text(value) ? text(value).split('\n').length : 0);
const fileName = (value: unknown) => text(value).split(/[\\/]/).at(-1) ?? '';

export const categoryOf = (tool: Tool): Category => categories[tool.name] ?? 'other';
export const isRunning = (tool: Tool) =>
  !tool.endedAt && tool.state !== 'denied' && tool.state !== 'approval';

// One line for a tool call: what it did, to what, and for edits how many lines went in and out.
export function describe(tool: Tool, active: boolean) {
  const category = categoryOf(tool);
  const input = fields(tool.input);
  let subject = '';
  let added = 0;
  let removed = 0;
  if (category === 'command')
    subject = text(input.description) || (text(input.command) || tool.input).trim().split('\n')[0];
  else if (category === 'edit') {
    subject = fileName(input.file_path ?? input.notebook_path);
    const edits = Array.isArray(input.edits) ? (input.edits as Record<string, unknown>[]) : [input];
    for (const edit of edits) {
      added += lineCount(edit.new_string ?? edit.content ?? edit.new_source);
      removed += lineCount(edit.old_string);
    }
  } else if (category === 'read') subject = fileName(input.file_path);
  else if (category === 'search') subject = text(input.pattern) || text(input.query);
  else if (category === 'web') subject = text(input.url) || text(input.query);
  else if (category === 'agent') subject = text(input.description);
  else subject = tool.name;
  const running = active && isRunning(tool);
  return {
    category,
    verb: outcomes[tool.state] ?? words[category][running ? 0 : 1],
    subject,
    added,
    removed,
    running,
    failed: ['failed', 'denied', 'cancelled', 'unknown'].includes(tool.state),
  };
}

// The folded line for a run of tool calls: what is happening now, or what was done.
export function summarize(work: Work, active: boolean, latest: boolean) {
  const tools = work.items.filter((item): item is Tool => item.kind === 'tool');
  const waiting = tools.find((tool) => tool.state === 'approval');
  const running = active ? tools.filter(isRunning) : [];
  const started = work.items[0].at;
  const last = work.items.at(-1)!;
  const ended = running.length
    ? undefined
    : tools.reduce(
        (latest, tool) => (tool.endedAt && tool.endedAt > latest ? tool.endedAt : latest),
        last.at,
      );
  let label: string;
  if (waiting)
    label = waiting.name === 'AskUserQuestion' ? 'Ожидает ответа' : 'Ожидает подтверждения';
  else if (running.length)
    label = `Сейчас: ${[...new Set(running.map((tool) => words[categoryOf(tool)][2]))].slice(0, 2).join(', ')}`;
  else if (!tools.length) label = active && latest ? 'Рассуждение' : 'Рассуждение';
  else {
    const counts = new Map<Category, number>();
    for (const tool of tools) counts.set(categoryOf(tool), (counts.get(categoryOf(tool)) ?? 0) + 1);
    label = [...counts].map(([category, count]) => words[category][3](count)).join(', ');
    const failed = tools.filter((tool) => ['failed', 'unknown'].includes(tool.state)).length;
    if (failed) label += `, не выполнено: ${failed}`;
  }
  return {
    label,
    waiting: !!waiting,
    running: running.length > 0 || (!tools.length && active && latest),
    started,
    ended,
  };
}

export function duration(from: string, to: string | number) {
  const ms = Math.max(0, (typeof to === 'number' ? to : Date.parse(to)) - Date.parse(from));
  const seconds = Math.floor(ms / 1000);
  if (seconds < 10) return `${(ms / 1000).toFixed(1)} сек.`;
  if (seconds < 60) return `${seconds} сек.`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} мин. ${seconds % 60} сек.`;
  return `${Math.floor(seconds / 3600)} ч ${Math.floor((seconds % 3600) / 60)} мин.`;
}
