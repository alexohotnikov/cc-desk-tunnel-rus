import { useCallback, useEffect, useRef, useState } from 'react';
import { effortSchema } from '@cc-desk-tunnel/protocol';
import type { Effort } from '@cc-desk-tunnel/protocol';

// Scheduled tasks belong to this computer: a task is a message the client sends by itself when its time
// comes. They live in one JSON file the user, this window and Claude (over SSH) may all edit; the file
// explains its own format, and a task that does not fit it is reported instead of run.
export type Schedule =
  | { type: 'once'; at: string }
  | { type: 'daily'; time: string }
  | { type: 'weekly'; days: number[]; time: string }
  | { type: 'interval'; minutes: number };
export type Target = { type: 'session'; sessionId: string } | { type: 'new'; projectPath: string };
export type Task = {
  id: string;
  name: string;
  enabled: boolean;
  prompt: string;
  schedule: Schedule;
  target: Target;
  model: string | null;
  effort: Effort | null;
};
// What the last due time came to; kept apart from the file so that running a task never rewrites it.
export type Outcome = { at: number; status: 'sent' | 'missed' | 'failed'; text: string };
type Progress = Record<string, { key: string; base: number; last?: Outcome }>;

export const guide = [
  'CC Desk Tunnel Запланированная задача клиента. Когда точка достигнута, клиент отправляет в сессия сообщение с меткой «запланированная задача», а содержимое запрашивается.',
  'Изменения в этом файле вступят в силу через несколько секунд без перезапуска; задачи с неверным форматом не будут запускаться, а причина будет подсвечена на панели «Запланированные задачи» клиента.',
  'Поля задачи: идентификатор (любая уникальная строка), имя, включено (истина/ложь), подсказка (не более 15 000 слов), расписание, цель, модель, усилия.',
  'Выберите одно из четырех расписаний, время местное: {"type":"ones","at":"2026-01-31T09:00"}, {"type":"daily","time":"09:00"},',
  '{"type":"еженедельно","days":[1,3,5],"time":"09:00"} (1=понедельник... 7=воскресенье), {"type":"интервал","минуты":60} (не менее 5).',
  'Цель Выберите один из двух: {"type":"session","sessionId":"…"}, чтобы продолжить существующий сессия; {"type":"new","projectPath":"D:\\\\project"}, чтобы каждый раз открывать новый сессия.',
  'модель и усилие могут быть нулевыми (текущие настройки сессии не изменятся); усилие может быть низким/средним/высоким/высоким/максимальным.',
  'Запускается только тогда, когда клиент запущен и подключен; любое сообщение, которое не может быть отправлено более чем через 10 минут после расписания, будет пропущено. В сессиях должно использоваться автоматическое утверждение, если они не проводятся без присмотра, иначе они будут зависать на утверждении.',
];
export const grace = 10 * 60_000;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseTask(value: unknown): Task {
  const fail = (reason: string): never => {
    throw new Error(reason);
  };
  if (!value || typeof value !== 'object') return fail('Не объект');
  const task = value as Record<string, unknown>;
  const text = (key: string, max: number) => {
    const field = task[key];
    if (typeof field !== 'string' || !field.trim() || field.length > max)
      return fail(`${key} должен быть непустым текстом длиной не более слов ${max}.`);
    return field as string;
  };
  const schedule = task.schedule as Record<string, unknown> | undefined;
  const target = task.target as Record<string, unknown> | undefined;
  const time = () =>
    typeof schedule?.time === 'string' && clock.test(schedule.time)
      ? schedule.time
      : fail('Schedule.time должно быть ЧЧ:ММ');
  let rule: Schedule;
  if (schedule?.type === 'once')
    rule =
      typeof schedule.at === 'string' && !Number.isNaN(new Date(schedule.at).getTime())
        ? { type: 'once', at: schedule.at }
        : fail('Schedule.at должно быть время в виде 2026-01-31T09:00');
  else if (schedule?.type === 'daily') rule = { type: 'daily', time: time() };
  else if (schedule?.type === 'weekly') {
    const days = schedule.days;
    if (
      !Array.isArray(days) ||
      !days.length ||
      days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
    )
      return fail('Schedule.days должен быть массивом от 1 до 7.');
    rule = { type: 'weekly', days: [...new Set(days as number[])].sort(), time: time() };
  } else if (schedule?.type === 'interval')
    rule =
      Number.isInteger(schedule.minutes) && (schedule.minutes as number) >= 5
        ? { type: 'interval', minutes: schedule.minutes as number }
        : fail('Расписание.минуты должно быть целым числом не менее 5.');
  else return fail('Schedule.type должен быть один раз/ежедневно/еженедельно/интервал');
  let where: Target;
  if (target?.type === 'session' && typeof target.sessionId === 'string' && target.sessionId)
    where = { type: 'session', sessionId: target.sessionId };
  else if (target?.type === 'new' && typeof target.projectPath === 'string' && target.projectPath)
    where = { type: 'new', projectPath: target.projectPath };
  else
    return fail(
      'целью должен быть {"type":"session","sessionId"} или {"type":"new","projectPath"}',
    );
  const effort = task.effort == null ? null : effortSchema.safeParse(task.effort).data;
  if (effort === undefined)
    return fail('усилие должно быть низким/средним/высоким/высоким/максимальным или нулевым.');
  if (task.model != null && (typeof task.model !== 'string' || !task.model.trim()))
    return fail('модель должна быть именем модели или нулевым значением');
  return {
    id: text('id', 120),
    name: text('name', 80),
    enabled: task.enabled !== false,
    prompt: text('prompt', 15000),
    schedule: rule,
    target: where,
    model: (task.model as string | null | undefined) ?? null,
    effort,
  };
}
// Reads the file's text. A task that cannot be understood is left out and named in `problems`; text that is
// not the expected JSON at all yields `broken`, and the caller keeps what it had.
export function parseTasks(text: string): { tasks: Task[]; problems: string[]; broken?: string } {
  let list: unknown;
  try {
    list = text.trim() ? (JSON.parse(text) as { tasks?: unknown }).tasks : [];
  } catch (error) {
    return {
      tasks: [],
      problems: [],
      broken: `Недействительный JSON: ${(error as Error).message}.`,
    };
  }
  if (!Array.isArray(list)) return { tasks: [], problems: [], broken: 'Отсутствует массив задач' };
  const tasks: Task[] = [];
  const problems: string[] = [];
  list.forEach((value, index) => {
    const name = (value as { name?: unknown } | null)?.name;
    const label = typeof name === 'string' && name ? `“${name}”` : `Задача ${index + 1}`;
    try {
      const task = parseTask(value);
      if (tasks.some((other) => other.id === task.id))
        throw new Error('идентификатор повторяется с другими задачами');
      tasks.push(task);
    } catch (error) {
      problems.push(`${label}：${(error as Error).message}`);
    }
  });
  return { tasks, problems };
}
export function formatTasks(tasks: Task[]) {
  return JSON.stringify({ 说明: guide, tasks }, null, 2) + '\n';
}

function at(day: Date, time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes).getTime();
}
// The first time the rule fires after `after`, in local time; null when it never will again.
export function nextRun(schedule: Schedule, after: number): number | null {
  if (schedule.type === 'once') {
    const time = new Date(schedule.at).getTime();
    return time > after ? time : null;
  }
  if (schedule.type === 'interval') return after + schedule.minutes * 60_000;
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(after);
    day.setDate(day.getDate() + offset);
    if (schedule.type === 'weekly' && !schedule.days.includes(day.getDay() || 7)) continue;
    const time = at(day, schedule.time);
    if (time > after) return time;
  }
  return null;
}
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export function describeSchedule(schedule: Schedule) {
  if (schedule.type === 'once') return `Один раз · ${stamp(new Date(schedule.at).getTime())}`;
  if (schedule.type === 'daily') return `Каждый день ${schedule.time}`;
  if (schedule.type === 'weekly')
    return `Каждую неделю: ${schedule.days.map((day) => weekdays[day - 1]).join(', ')} ${schedule.time}`;
  return schedule.minutes % 60
    ? `Каждые ${schedule.minutes} мин.`
    : `Каждые ${schedule.minutes / 60} ч`;
}
export function stamp(time: number) {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
// The message a due task sends: the user's prompt under a line saying where it came from.
export function taskMessage(task: Task, due: number) {
  return `[Задача по расписанию «${task.name}» · Время ${stamp(due)}]

${task.prompt}`;
}

const storageKey = 'proxy-schedules';
const progressKey = 'proxy-schedule-progress';
function readProgress(): Progress {
  try {
    const value = JSON.parse(localStorage.getItem(progressKey) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}
async function loadFile(): Promise<{ path: string; text: string }> {
  if (window.desktop) return window.desktop.loadSchedules(formatTasks([]));
  return { path: '', text: localStorage.getItem(storageKey) ?? '' };
}

export type Schedules = {
  tasks: Task[];
  // Tasks in the file that were left out, and why.
  problems: string[];
  path: string;
  next: (task: Task) => number | null;
  last: (task: Task) => Outcome | undefined;
  save: (tasks: Task[]) => Promise<void>;
  runNow: (task: Task) => Promise<void>;
};
// Keeps the tasks in step with the file and sends each one when it is due. `send` delivers a task's message:
// it answers false while that is not possible yet (not connected, the session is busy) and rejects when it
// went wrong.
// `report` hears of every run that did not go out.
export function useSchedules(
  send: (task: Task, due: number) => Promise<boolean>,
  report?: (task: Task, outcome: Outcome) => void,
  enabled = true,
) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [path, setPath] = useState('');
  const [progress, setProgress] = useState<Progress>(readProgress);
  const current = useRef({ tasks, progress, send, report });
  current.current = { tasks, progress, send, report };
  const busy = useRef(false);

  const record = useCallback((update: (progress: Progress) => Progress) => {
    const next = update(current.current.progress);
    current.current.progress = next;
    localStorage.setItem(progressKey, JSON.stringify(next));
    setProgress(next);
  }, []);
  const accept = useCallback(
    (text: string) => {
      const parsed = parseTasks(text);
      setProblems(
        parsed.broken ? [`Файл конфигурации не используется: ${parsed.broken}.`] : parsed.problems,
      );
      // A file that cannot be read at all changes nothing: the tasks already loaded keep running.
      if (parsed.broken) return;
      setTasks(parsed.tasks);
      // A task counts from the moment it appears or its rule changes, never from before.
      record((progress) =>
        Object.fromEntries(
          parsed.tasks.map((task) => {
            const key = JSON.stringify(task.schedule);
            const known = progress[task.id];
            return [task.id, known?.key === key ? known : { key, base: Date.now() }];
          }),
        ),
      );
    },
    [record],
  );
  useEffect(() => {
    if (!enabled) return;
    void loadFile().then((file) => {
      setPath(file.path);
      accept(file.text);
    });
    return window.desktop?.onSchedulesChanged(accept);
  }, [accept, enabled]);

  const settle = useCallback(
    (task: Task, status: Outcome['status'], text: string) => {
      if (status !== 'sent') current.current.report?.(task, { at: Date.now(), status, text });
      record((progress) => ({
        ...progress,
        [task.id]: {
          ...progress[task.id]!,
          base: Date.now(),
          last: { at: Date.now(), status, text },
        },
      }));
    },
    [record],
  );
  const attempt = useCallback(
    async (task: Task, due: number) => {
      try {
        if (!(await current.current.send(task, due))) return false;
        settle(task, 'sent', 'Отправлено');
      } catch (error) {
        settle(task, 'failed', error instanceof Error ? error.message : 'Отправка не удалась');
      }
      return true;
    },
    [settle],
  );
  useEffect(() => {
    if (!enabled) return;
    const tick = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        for (const task of current.current.tasks) {
          const state = current.current.progress[task.id];
          if (!task.enabled || !state) continue;
          const due = nextRun(task.schedule, state.base);
          if (due === null || due > Date.now()) continue;
          // While it cannot be sent it is tried again on every tick, until it is too late to be worth it.
          if (Date.now() - due > grace) settle(task, 'missed', `Пропущен один из ${stamp(due)}`);
          else await attempt(task, due);
        }
      } finally {
        busy.current = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 15_000);
    return () => clearInterval(timer);
  }, [attempt, settle, enabled]);

  const save = useCallback(
    async (tasks: Task[]) => {
      const text = formatTasks(tasks);
      if (window.desktop) await window.desktop.saveSchedules(text);
      else localStorage.setItem(storageKey, text);
      accept(text);
    },
    [accept],
  );
  const result: Schedules = {
    tasks,
    problems,
    path,
    next: (task) => {
      const state = progress[task.id];
      return task.enabled && state ? nextRun(task.schedule, state.base) : null;
    },
    last: (task) => progress[task.id]?.last,
    save,
    runNow: async (task) => {
      if (!(await attempt(task, Date.now())))
        settle(
          task,
          'failed',
          'Невозможно отправить сейчас: соединение не установлено или целевой сессия запущен.',
        );
    },
  };
  return result;
}
