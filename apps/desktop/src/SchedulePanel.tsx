import { useState } from 'react';
import { CalendarClock, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { Effort, NativeCapabilities, Session } from '@cc-desk-tunnel/protocol';
import { folderName } from './paths.ts';
import { describeSchedule, parseTasks, stamp } from './schedules.ts';
import type { Schedule, Schedules, Task } from './schedules.ts';
import { IconButton } from './ui.tsx';
import { modelName } from './modelNames.ts';
import HelpLink from './HelpLink.tsx';

// The editor's fields: every kind of rule and target keeps its own input, so switching kinds loses nothing.
type Form = {
  id: string;
  enabled: boolean;
  name: string;
  prompt: string;
  kind: Schedule['type'];
  at: string;
  time: string;
  days: number[];
  minutes: string;
  target: 'session' | 'new';
  sessionId: string;
  projectPath: string;
  model: string;
  effort: string;
};
const efforts: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
// Where Anthropic says what a subscription sign-in is meant for.
const usagePolicy = 'https://code.claude.com/docs/en/legal-and-compliance';

function formOf(task: Task | null, sessions: Session[], projects: string[]): Form {
  const rule = task?.schedule;
  return {
    id: task?.id ?? crypto.randomUUID(),
    enabled: task?.enabled ?? true,
    name: task?.name ?? '',
    prompt: task?.prompt ?? '',
    kind: rule?.type ?? 'daily',
    at: rule?.type === 'once' ? rule.at : stamp(Date.now() + 3_600_000).replace(' ', 'T'),
    time: rule?.type === 'daily' || rule?.type === 'weekly' ? rule.time : '09:00',
    days: rule?.type === 'weekly' ? rule.days : [1, 2, 3, 4, 5],
    minutes: String(rule?.type === 'interval' ? rule.minutes : 60),
    target: task?.target.type ?? (sessions.length ? 'session' : 'new'),
    sessionId: task?.target.type === 'session' ? task.target.sessionId : (sessions[0]?.id ?? ''),
    projectPath:
      task?.target.type === 'new'
        ? task.target.projectPath
        : (projects[0] ?? sessions[0]?.projectPath ?? ''),
    model: task?.model ?? '',
    effort: task?.effort ?? '',
  };
}
function taskOf(form: Form) {
  const schedule =
    form.kind === 'once'
      ? { type: form.kind, at: form.at }
      : form.kind === 'daily'
        ? { type: form.kind, time: form.time }
        : form.kind === 'weekly'
          ? { type: form.kind, days: form.days, time: form.time }
          : { type: form.kind, minutes: Number(form.minutes) };
  return {
    id: form.id,
    name: form.name.trim(),
    enabled: form.enabled,
    prompt: form.prompt.trim(),
    schedule,
    target:
      form.target === 'session'
        ? { type: form.target, sessionId: form.sessionId }
        : { type: form.target, projectPath: form.projectPath.trim() },
    model: form.model || null,
    effort: form.effort || null,
  };
}

function Editor({
  task,
  sessions,
  projects,
  capabilities,
  save,
  cancel,
}: {
  task: Task | null;
  sessions: Session[];
  projects: string[];
  capabilities: NativeCapabilities | null;
  save: (task: Task) => Promise<void>;
  cancel: () => void;
}) {
  const [form, setForm] = useState(() => formOf(task, sessions, projects));
  const [failure, setFailure] = useState<string | null>(null);
  const change = (values: Partial<Form>) => {
    setFailure(null);
    setForm((current) => ({ ...current, ...values }));
  };
  const session = sessions.find((item) => item.id === form.sessionId);
  const models = [
    ...new Set([...(capabilities?.models.map((model) => model.value) ?? []), form.model]),
  ].filter(Boolean);
  return (
    <form
      className="schedule-form"
      onSubmit={(event) => {
        event.preventDefault();
        // The same check the file goes through, so the window cannot write a task it would then refuse.
        const checked = parseTasks(JSON.stringify({ tasks: [taskOf(form)] }));
        if (!checked.tasks[0])
          return setFailure(checked.problems[0] ?? 'Содержание задачи неполное.');
        save(checked.tasks[0]).catch((error: Error) => setFailure(error.message));
      }}
    >
      <label>
        {'Название'}
        <input
          aria-label={'Название задачи'}
          value={form.name}
          maxLength={80}
          onChange={(event) => change({ name: event.target.value })}
        />
      </label>
      <label>
        {'подсказать слово'}
        <textarea
          aria-label={'подсказать слово'}
          rows={6}
          value={form.prompt}
          maxLength={15000}
          onChange={(event) => change({ prompt: event.target.value })}
        />
      </label>
      <div className="schedule-fields">
        <label>
          {'Повторить'}
          <select
            aria-label={'Повторить правила'}
            value={form.kind}
            onChange={(event) => change({ kind: event.target.value as Form['kind'] })}
          >
            <option value="once">{'только один раз'}</option>
            <option value="daily">{'каждый день'}</option>
            <option value="weekly">{'За неделю'}</option>
            <option value="interval">{'по интервалу'}</option>
          </select>
        </label>
        {form.kind === 'once' && (
          <label>
            {'время'}
            <input
              aria-label={'время работы'}
              type="datetime-local"
              value={form.at}
              onChange={(event) => change({ at: event.target.value })}
            />
          </label>
        )}
        {(form.kind === 'daily' || form.kind === 'weekly') && (
          <label>
            {'время'}
            <input
              aria-label={'время работы'}
              type="time"
              value={form.time}
              onChange={(event) => change({ time: event.target.value })}
            />
          </label>
        )}
        {form.kind === 'interval' && (
          <label>
            {'Интервал (минуты)'}
            <input
              aria-label={'Интервальные минуты'}
              type="number"
              min={5}
              value={form.minutes}
              onChange={(event) => change({ minutes: event.target.value })}
            />
          </label>
        )}
      </div>
      {form.kind === 'weekly' && (
        <div className="schedule-days" role="group" aria-label={'неделя'}>
          {weekdays.map((name, index) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={form.days.includes(index + 1)}
                onChange={(event) =>
                  change({
                    days: event.target.checked
                      ? [...form.days, index + 1]
                      : form.days.filter((day) => day !== index + 1),
                  })
                }
              />
              {'неделя'}
              {name}
            </label>
          ))}
        </div>
      )}
      <div className="schedule-fields">
        <label>
          {'отправить в'}
          <select
            aria-label={'отправить в'}
            value={form.target}
            onChange={(event) => change({ target: event.target.value as Form['target'] })}
          >
            <option value="session">{'Продолжить существующий разговор'}</option>
            <option value="new">{'Каждая новая сессия'}</option>
          </select>
        </label>
        {form.target === 'session' ? (
          <label>
            {'Сессия'}
            <select
              aria-label={'целевой сессия'}
              value={form.sessionId}
              onChange={(event) => change({ sessionId: event.target.value })}
            >
              {!session && (
                <option value={form.sessionId}>{'(Сессия больше не существует)'}</option>
              )}
              {sessions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {folderName(item.projectPath)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            {'Каталог проекта'}
            <input
              aria-label={'Каталог проекта'}
              list="schedule-projects"
              value={form.projectPath}
              onChange={(event) => change({ projectPath: event.target.value })}
            />
            <datalist id="schedule-projects">
              {[...new Set([...projects, ...sessions.map((item) => item.projectPath)])].map(
                (path) => (
                  <option key={path} value={path} />
                ),
              )}
            </datalist>
          </label>
        )}
      </div>
      <div className="schedule-fields">
        <label>
          {'Модель'}
          <select
            aria-label={'модель задачи'}
            value={form.model}
            onChange={(event) => change({ model: event.target.value })}
          >
            <option value="">{'Без изменений'}</option>
            {models.map((model) => (
              <option key={model} value={model}>
                {(() => {
                  const found = capabilities?.models.find((item) => item.value === model);
                  return found ? modelName(found) : model;
                })()}
              </option>
            ))}
          </select>
        </label>
        <label>
          {'Глубина рассуждений'}
          <select
            aria-label={'сила рассуждения задачи'}
            value={form.effort}
            onChange={(event) => change({ effort: event.target.value })}
          >
            <option value="">{'Без изменений'}</option>
            {efforts.map((effort) => (
              <option key={effort} value={effort}>
                {effort}
              </option>
            ))}
          </select>
        </label>
      </div>
      {form.target === 'session' &&
        session &&
        session.permissionMode !== 'auto' &&
        session.permissionMode !== 'bypassPermissions' && (
          <p className="schedule-warning" role="status">
            {
              'Этот сессия не является автоматическим утверждением: если его оставить без присмотра, задача будет припаркована в области утверждения, пока ее кто-нибудь не обработает.'
            }
          </p>
        )}
      {form.target === 'session' && session?.permissionMode === 'bypassPermissions' && (
        <p className="schedule-warning" role="status">
          {
            'Этот сессия обходит разрешения: задача ничего не делает без запроса, если ее оставить без присмотра.'
          }
        </p>
      )}
      {failure && (
        <p className="error-text" role="alert">
          {failure}
        </p>
      )}
      <div className="schedule-actions">
        <button type="button" className="button" onClick={cancel}>
          {'Отмена'}
        </button>
        <button type="submit" className="button primary">
          {'Сохранить задачу'}
        </button>
      </div>
    </form>
  );
}

// The tasks are listed in the side column; the main area holds the editor, or says what the page is for.
export default function SchedulePanel({
  schedules,
  sessions,
  projects,
  capabilities,
}: {
  schedules: Schedules;
  sessions: Session[];
  projects: string[];
  capabilities: NativeCapabilities | null;
}) {
  // `null` is a new task; `undefined` shows the overview.
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  const [removing, setRemoving] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { tasks } = schedules;
  const store = (next: Task[]) =>
    schedules.save(next).catch((error: Error) => setFailure(error.message));
  const where = (task: Task) => {
    if (task.target.type === 'new') return `Новая сессия · ${folderName(task.target.projectPath)}`;
    const { sessionId } = task.target;
    return (
      sessions.find((session) => session.id === sessionId)?.title ?? 'Сеанс больше не существует'
    );
  };
  return (
    <>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand">{'Задачи по расписанию'}</span>
          <HelpLink article="schedules" title={'Как использовать запланированные задачи'} />
        </div>
        <button type="button" className="side-action" onClick={() => setEditing(null)}>
          <Plus />
          {'Создать новую задачу'}
        </button>
        <nav className="session-list" aria-label={'список задач'}>
          <div className="list-heading">{'Задача'}</div>
          {tasks.length === 0 && <p className="project-empty">{'Нет запланированных задач'}</p>}
          {tasks.map((task) => {
            const next = schedules.next(task);
            const last = schedules.last(task);
            return (
              <div
                key={task.id}
                className={`schedule-row ${editing?.id === task.id ? 'selected' : ''}`}
              >
                <input
                  type="checkbox"
                  aria-label={`Включить ${task.name}`}
                  checked={task.enabled}
                  onChange={(event) =>
                    void store(
                      tasks.map((item) =>
                        item.id === task.id ? { ...item, enabled: event.target.checked } : item,
                      ),
                    )
                  }
                />
                <span>
                  <strong>{task.name}</strong>
                  <small>
                    {describeSchedule(task.schedule)} · {where(task)}
                  </small>
                  <small>
                    {task.enabled
                      ? next
                        ? `В следующий раз ${stamp(next)}`
                        : 'больше не побегу'
                      : 'Деактивирован'}
                    {last && ` · Последний ${stamp(last.at)}${last.text}`}
                  </small>
                  <span className="schedule-row-actions">
                    <IconButton
                      title={`Запустите ${task.name} прямо сейчас.`}
                      onClick={() => void schedules.runNow(task)}
                    >
                      <Play />
                    </IconButton>
                    <IconButton
                      title={`Редактировать ${task.name}`}
                      onClick={() => setEditing(task)}
                    >
                      <Pencil />
                    </IconButton>
                    {removing === task.id ? (
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => {
                          setRemoving(null);
                          if (editing?.id === task.id) setEditing(undefined);
                          void store(tasks.filter((item) => item.id !== task.id));
                        }}
                      >
                        {'Подтвердить удаление'}
                      </button>
                    ) : (
                      <IconButton
                        title={`Удалить ${task.name}`}
                        onClick={() => setRemoving(task.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    )}
                  </span>
                </span>
              </div>
            );
          })}
        </nav>
      </aside>
      <main className="workspace">
        <section className="page" aria-label={'Задачи по расписанию'}>
          {editing !== undefined ? (
            <div className="page-body">
              <h1 className="page-title">{editing ? 'Изменить задачу' : 'Создать новую задачу'}</h1>
              <div className="card">
                <Editor
                  key={editing?.id ?? 'new'}
                  task={editing}
                  sessions={sessions}
                  projects={projects}
                  capabilities={capabilities}
                  cancel={() => setEditing(undefined)}
                  save={async (task) => {
                    await schedules.save(
                      tasks.some((item) => item.id === task.id)
                        ? tasks.map((item) => (item.id === task.id ? task : item))
                        : [...tasks, task],
                    );
                    setEditing(undefined);
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="page-body page-center">
              <div className="empty-state">
                <CalendarClock />
                <h2>{'Планирование задач'}</h2>
                <p className="muted">
                  {
                    'Когда придет время, клиент на этом компьютере отправит в сессия сообщение с меткой «запланированная задача», и пусть Claude Code выполнит за вас повторяющиеся задачи.'
                  }
                </p>
                <button type="button" className="button primary" onClick={() => setEditing(null)}>
                  {'Создать новую задачу'}
                </button>
              </div>
              <ul className="page-notes muted">
                <li>
                  {
                    'Запускается только тогда, когда клиент запущен и подключен; тот, который не может быть отправлен на 10 минут позже запланированного, будет пропущен.'
                  }
                </li>
                <li>
                  {
                    'Разрешите целевому сессии использовать автоматическое одобрение, когда он находится без присмотра, иначе он будет остановлен после утверждения.'
                  }
                </li>
                <li>
                  {
                    'Задания отправляются программой автоматически. При входе в систему с учетной записью подписки официальная квота устанавливается в соответствии с обычным личным использованием. Пожалуйста, проверьте, подходит ли автоматическая отправка.'
                  }
                  <button
                    type="button"
                    className="text-link"
                    onClick={() =>
                      window.desktop
                        ? void window.desktop.openExternal(usagePolicy)
                        : void window.open(usagePolicy)
                    }
                  >
                    {'Официальная инструкция по применению'}
                  </button>
                  {'Используйте свое собственное суждение.'}
                </li>
                {schedules.path && (
                  <li>
                    {'Конфигурационный файл '}
                    <code>{schedules.path}</code>
                    {
                      ': вы можете редактировать его напрямую или позволить Claude установить его за вас, что вступит в силу в течение нескольких секунд.'
                    }
                  </li>
                )}
              </ul>
              {[...schedules.problems, ...(failure ? [failure] : [])].map((problem) => (
                <p key={problem} className="error-text" role="alert">
                  {problem}
                </p>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
