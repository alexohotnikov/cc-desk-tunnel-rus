import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { platformOf } from '@cc-desk-tunnel/protocol';
import {
  ArrowLeft,
  Bell,
  Cable,
  FileText,
  Globe,
  Hourglass,
  Info,
  Keyboard,
  LogOut,
  Palette,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  SquareTerminal,
  UserRound,
} from 'lucide-react';
import type { ConnectedDevice, ProxyClient } from './client.ts';
import WebAccessSettings from './WebAccessSettings.tsx';
import InstallAppSettings from './InstallAppSettings.tsx';
import type { ConnectionForm } from './LoginPage.tsx';
import { connectionWaits, setPrefs, themes, usePrefs, waitRange } from './prefs.ts';
import { viewModes } from './transcriptView.ts';
import type { NotifyKind } from './prefs.ts';
import { waitFields } from './setting-fields.ts';
import { inSummary, sampleStats, statFields, summaryText } from './turnStats.ts';
import { barText, inBar, sampleSession, sessionFields } from './sessionStats.ts';
import { GithubMark, openProject, project } from './project.tsx';
import { selfUpdating } from './platform.ts';
import GlobalInstructions from './GlobalInstructions.tsx';
import IdleCompactionSettings from './IdleCompactionSettings.tsx';
import SettingsPanel from './SettingsPanel.tsx';
import { useShared } from './shared.ts';
import type { Account } from './shared.ts';
import ShellSettings from './ShellSettings.tsx';
import ShortcutSettings from './ShortcutSettings.tsx';
import HelpLink from './HelpLink.tsx';
import { IconButton, Page, PageHelp, Row, SettingsHeading, Switch } from './ui.tsx';
import type { MenuItem } from './ui.tsx';

export type Section =
  | 'general'
  | 'appearance'
  | 'connection'
  | 'notifications'
  | 'shortcuts'
  | 'context'
  | 'shell'
  | 'web'
  | 'account'
  | 'claude'
  | 'instructions'
  | 'install'
  | 'about';
// The groups say where their settings are kept and what they apply to: this computer, the service (for every device
// connected to it), or Claude Code's own files on the cloud host. `words` is what the search box matches besides the
// name: the settings found inside.
export const sections: {
  id: Section;
  name: string;
  group: string;
  icon: typeof Bell;
  words: string;
}[] = [
  {
    id: 'general',
    name: 'Общие',
    group: 'Этот компьютер',
    icon: Settings,
    words:
      'Окно Панель задач Фон Старт Обычный сессия Папка разговора Запись кэша Занять Очистка Утверждение Обход разрешений',
  },
  {
    id: 'appearance',
    name: 'Оформление',
    group: 'Этот компьютер',
    icon: Palette,
    words:
      'Тема Темный светлый Рабочие шаги Сводка ответов Панель разговора Поле ввода Использование квоты Кэш скорости первого слова',
  },
  {
    id: 'connection',
    name: 'Подключиться',
    group: 'Этот компьютер',
    icon: Cable,
    words:
      'Запомнить учетные данные Автоматический вход в систему Открытие нескольких подключений Служба входа в систему Примечания Тайм-аут ожидания сервера Windows SSH Канал выполнения',
  },
  {
    id: 'notifications',
    name: 'Уведомления',
    group: 'Этот компьютер',
    icon: Bell,
    words:
      'Напоминание о завершении ответа на вопрос об утверждении запланированного задания Звук подсказки о подключении',
  },
  {
    id: 'shortcuts',
    name: 'Горячие клавиши',
    group: 'Этот компьютер',
    icon: Keyboard,
    words: 'Комбинации клавиш клавиатуры Горячие клавиши Назад Вперед Масштаб боковой панели',
  },
  {
    id: 'context',
    name: 'Контекст и кеш',
    group: 'Сервер',
    icon: Hourglass,
    words:
      'Автоматическое сжатие, быстрое сжатие, истечение срока действия кэша, контекст простоя, компактный',
  },
  {
    id: 'shell',
    name: 'Shell',
    group: 'Сервер',
    icon: SquareTerminal,
    words: 'PowerShellGit Bash Настройки терминала командного сценария',
  },
  {
    id: 'web',
    name: 'Доступ через браузер',
    group: 'Сервер',
    icon: Globe,
    words:
      'Сертификат веб-страницы, доменное имя, двухэтапная проверка, вход в браузер через обратный прокси-сервер',
  },
  {
    id: 'account',
    name: 'Аккаунт и лимиты',
    group: 'Claude Code',
    icon: UserRound,
    words: 'Вход Выйти Использование подписки Журнал вызовов Сбросить квоту чтения',
  },
  {
    id: 'claude',
    name: 'Настройки CLI',
    group: 'Claude Code',
    icon: SlidersHorizontal,
    words:
      'Автосжатие Think Fast Mode Контрольная точка памяти Кэш Языковая модель Альтернативная модель Инструмент подписи Поиск',
  },
  {
    id: 'instructions',
    name: 'Глобальные инструкции',
    group: 'Claude Code',
    icon: FileText,
    words: 'CLAUDE.md AGENTS.md Слово-подсказка Описание',
  },
  {
    id: 'install',
    name: 'Приложение для телефона',
    group: 'Прочее',
    icon: Smartphone,
    words: 'Добавить в телефон Установить Имя Значок Значок',
  },
  {
    id: 'about',
    name: 'О приложении и обновления',
    group: 'Прочее',
    icon: Info,
    words:
      'Обновление версии Проверка наличия обновлений Домашняя страница проекта Журнал Устранение неполадок Отключение консоли инструментов разработчика',
  },
];
// The heading of the settings guide (help-content.ts) that tells about a page.
// The help each settings page's "?" opens: the article on what its settings are for.
const pageHelp: Partial<Record<Section, string>> = {
  connection: 'execution#waits',
  notifications: 'background',
  shortcuts: 'conversation',
  context: 'context',
  shell: 'execution#shell',
  web: 'browser',
  account: 'quota',
  claude: 'settings#cli',
  instructions: 'memory',
  about: 'upgrade',
};
// What a page's settings apply to, said under its title.
const here = (browser: boolean) =>
  browser
    ? 'Сохраняется только в этом браузере, влияет только на открытые здесь страницы.'
    : 'Сохраняется только на этом компьютере, влияет только на этот клиент.';
const everyDevice =
  'Сохраненный на сервере, он вступает в силу на всех подключенных к нему устройствах.';
const thisDevice = 'Сохраненное на сервере, оно вступит в силу только на этом компьютере.';
const kinds: { key: NotifyKind; title: string; detail: string }[] = [
  { key: 'done', title: 'Задача завершена', detail: 'Claude Code выполнил раунд заданий' },
  {
    key: 'failed',
    title: 'Ошибка выполнения задачи',
    detail: 'Раунд миссии завершен из-за ошибки',
  },
  {
    key: 'approval',
    title: 'Ожидает подтверждения',
    detail: 'Есть операции, требующие вашего разрешения или отказа',
  },
  {
    key: 'question',
    title: 'Claude задаёт вопрос',
    detail: 'Claude Чтобы продолжить, вам нужно ответить на вопрос.',
  },
  {
    key: 'schedule',
    title: 'Задача по расписанию не отправлена',
    detail: 'Задача, отправленная в точку, не выполнена или была пропущена',
  },
  {
    key: 'connection',
    title: 'Соединение прервано',
    detail: 'Соединение с сервисом неожиданно потерялось',
  },
];

// How much of the work behind a reply is shown is a choice of this computer's window too.
function ThemeSettings() {
  const { theme } = usePrefs();
  return (
    <>
      <h2 className="page-heading">{'Тема'}</h2>
      <div className="card">
        <div className="setting-row stat-picks">
          <span>
            <strong>{'Тема'}</strong>
            <small>
              {'Переключение с настройкой света или темноты системы при следовании за системой'}
            </small>
          </span>
          <div className="stat-chips" role="radiogroup" aria-label={'Тема'}>
            {themes.map((entry) => (
              <button
                type="button"
                key={entry.theme}
                role="radio"
                className="stat-chip"
                aria-checked={entry.theme === theme}
                onClick={() => setPrefs((prefs) => ({ ...prefs, theme: entry.theme }))}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function TranscriptViewSettings() {
  const { view } = usePrefs();
  const set = (values: Partial<typeof view>) =>
    setPrefs((prefs) => ({ ...prefs, view: { ...prefs.view, ...values } }));
  const current = viewModes.find((entry) => entry.mode === view.mode) ?? viewModes[0];
  return (
    <>
      <h2 className="page-heading">{'Индикация рабочих этапов'}</h2>
      <div className="card">
        <div className="setting-row stat-picks">
          <span>
            <strong>{'покажи сколько'}</strong>
            <small>{current.detail}</small>
          </span>
          <div className="stat-chips" role="radiogroup" aria-label={'Индикация рабочих этапов'}>
            {viewModes.map((entry) => (
              <button
                type="button"
                key={entry.mode}
                role="radio"
                className="stat-chip"
                aria-checked={entry.mode === view.mode}
                onClick={() => set({ mode: entry.mode })}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// The strip under the input box: its two parts each show the figures switched on, and open a card with all of them.
function SessionBarSettings() {
  const { sessionBar } = usePrefs();
  const set = (values: Partial<typeof sessionBar>) =>
    setPrefs((prefs) => ({ ...prefs, sessionBar: { ...prefs.sessionBar, ...values } }));
  const preview = (['session', 'tokens'] as const)
    .map((group) => barText(group, sampleSession, sessionBar.summary))
    .filter(Boolean)
    .join('　　');
  return (
    <>
      <h2 className="page-heading">{'Панель сессии'}</h2>
      <div className="card">
        <Row
          title={'Показать панель разговора'}
          detail={
            'Строка под полем ввода: количество раундов, шагов, скорость и использование токенов за всю сессию.'
          }
        >
          <Switch
            label={'Показать панель разговора'}
            checked={sessionBar.enabled}
            onChange={(enabled) => set({ enabled })}
          />
        </Row>
        <div className="setting-row stat-picks">
          <span>
            <strong>{'Показать в панели разговоров'}</strong>
            <small>
              {preview || 'Если ни один из них не выбран, каждый блок отображает только свое имя.'}
            </small>
          </span>
          <div className="stat-chips" role="group" aria-label={'Показать в панели разговоров'}>
            {sessionFields.map((field) => {
              const on = inBar(field, sessionBar.summary);
              return (
                <button
                  type="button"
                  key={field.key}
                  className="stat-chip"
                  aria-pressed={on}
                  disabled={!sessionBar.enabled}
                  onClick={() => set({ summary: { ...sessionBar.summary, [field.key]: !on } })}
                >
                  {field.label}
                </button>
              );
            })}
          </div>
        </div>
        <Row title={'Сбросить настройки'} detail={'Выбор здесь не влияет на детали после нажатия.'}>
          <button
            type="button"
            className="button"
            disabled={Object.keys(sessionBar.summary).length === 0}
            onClick={() => set({ summary: {} })}
          >
            {'Сбросить настройки'}
          </button>
        </Row>
      </div>
    </>
  );
}

// The line under each reply is a choice of this computer's window, so it works outside the desktop app too.
function ReplyStats() {
  const { stats } = usePrefs();
  const set = (values: Partial<typeof stats>) =>
    setPrefs((prefs) => ({ ...prefs, stats: { ...prefs.stats, ...values } }));
  return (
    <>
      <h2 className="page-heading">{'Сводка ответа'}</h2>
      <div className="card">
        <Row
          title={'Показать сводку ответов'}
          detail={
            'В конце каждого раунда ответов есть небольшая кнопка. Нажмите на нее, чтобы увидеть полную информацию.'
          }
          help="context#numbers"
        >
          <Switch
            label={'Показать сводку ответов'}
            checked={stats.enabled}
            onChange={(enabled) => set({ enabled })}
          />
        </Row>
        <div className="setting-row stat-picks">
          <span>
            <strong>{'Показано вкратце'}</strong>
            <small>
              {summaryText(sampleStats, stats.summary) ||
                'Если ни один из них не выбран, будут отображаться только «Сведения об использовании».'}
            </small>
          </span>
          <div className="stat-chips" role="group" aria-label={'Показано вкратце'}>
            {statFields.map((field) => {
              const on = inSummary(field, stats.summary);
              return (
                <button
                  type="button"
                  key={field.key}
                  className="stat-chip"
                  aria-pressed={on}
                  disabled={!stats.enabled}
                  onClick={() => set({ summary: { ...stats.summary, [field.key]: !on } })}
                >
                  {field.label}
                </button>
              );
            })}
          </div>
        </div>
        <Row title={'Сбросить настройки'} detail={'Выбор здесь не повлияет на данные в деталях.'}>
          <button
            type="button"
            className="button"
            disabled={Object.keys(stats.summary).length === 0}
            onClick={() => set({ summary: {} })}
          >
            {'Сбросить настройки'}
          </button>
        </Row>
      </div>
    </>
  );
}

// A number of seconds, taken when the field is left or Enter is pressed; anything out of range is put back.
function Seconds({
  label,
  value,
  change,
}: {
  label: string;
  value: number;
  change: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const seconds = Number(text);
    if (Number.isInteger(seconds) && seconds >= waitRange.min && seconds <= waitRange.max)
      change(seconds);
    else setText(String(value));
  };
  return (
    <span className="setting-actions">
      <input
        className="setting-number"
        type="number"
        min={waitRange.min}
        max={waitRange.max}
        aria-label={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
      {'сек.'}
    </span>
  );
}

// The computer's connections, each a window of its own to a service of its own: see electron/connections.cjs.
function Connections() {
  const [list, setList] = useState<Account[]>([]);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState('');
  const names = useShared('connections');
  // Whether a window is open is its process's to tell, so it is asked again while the page is shown.
  useEffect(() => {
    const read = () => void window.desktop!.accounts().then(setList);
    read();
    const timer = setInterval(read, 2000);
    return () => clearInterval(timer);
  }, [names]);
  const act = (work: Promise<Account[] | void>) =>
    work.then(
      (next) => {
        setError('');
        if (next) setList(next);
        return true;
      },
      (failure) => {
        setError(
          String(failure?.message ?? failure).replace(/^.*?'(accounts|login):\w+': (Error: )?/, ''),
        );
        return false;
      },
    );
  return (
    <>
      <h2 className="page-heading">{'Сохранённые подключения'}</h2>
      <div className="card">
        {list
          .map((item) => ({ ...item, label: item.label || 'Подключение без сохранённого адреса' }))
          .map((entry) => (
            <Row key={entry.id} title={entry.label} detail={entry.name ? entry.url : undefined}>
              {editing?.id === entry.id ? (
                <form
                  className="setting-actions"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act(window.desktop!.renameAccount(entry.id, editing.name)).then(
                      (done) => done && setEditing(null),
                    );
                  }}
                >
                  <input
                    className="setting-name"
                    aria-label={'Имя примечания'}
                    placeholder={'Если оставить пустым, будет отображен адрес службы.'}
                    maxLength={24}
                    autoFocus
                    value={editing.name}
                    onChange={(event) => setEditing({ id: entry.id, name: event.target.value })}
                  />
                  <button type="submit" className="button">
                    {'Сохранить'}
                  </button>
                  <button type="button" className="button" onClick={() => setEditing(null)}>
                    {'Отмена'}
                  </button>
                </form>
              ) : (
                <span className="setting-actions">
                  {!entry.current && (
                    <button
                      type="button"
                      className="button"
                      aria-label={`Открыть ${entry.label}`}
                      onClick={() => void act(window.desktop!.openAccount(entry.id))}
                    >
                      {entry.open ? 'переключиться на' : 'Открыть'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="button"
                    aria-label={`Имя примечания ${entry.label}`}
                    onClick={() => setEditing({ id: entry.id, name: entry.name })}
                  >
                    {'Имя примечания'}
                  </button>
                  {!entry.current && (
                    <button
                      type="button"
                      className="button danger"
                      aria-label={`Удалить ${entry.label}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Удалить сохранённое подключение «${entry.label}»? Его токен, черновики и задачи по расписанию на этом компьютере тоже будут удалены. Сессии на сервере сохранятся.`,
                          )
                        )
                          void act(window.desktop!.forgetAccount(entry.id));
                      }}
                    >
                      {'Удалить'}
                    </button>
                  )}
                </span>
              )}
            </Row>
          ))}
        <Row title={'Новое окно подключения'}>
          <button
            type="button"
            className="button"
            onClick={() => void act(window.desktop!.newLoginWindow())}
          >
            {'Открыть'}
          </button>
        </Row>
      </div>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

// The history read before and kept here; clearing it has every session read from the service again. Each
// connection keeps its own: a sign-in window, no connection's, has none to show.
function HistoryCacheCard({ client }: { client: ProxyClient }) {
  const [stats, setStats] = useState<Awaited<ReturnType<ProxyClient['disk']['stats']>>>(null);
  const read = () => void client.disk.stats().then(setStats);
  useEffect(read, [client]);
  if (!stats || window.desktop?.boot?.launcher) return null;
  const size = !stats.bytes
    ? ''
    : stats.bytes < 1024 * 1024
      ? `О ${Math.ceil(stats.bytes / 1024)} КБ · `
      : stats.bytes < 1024 * 1024 * 1024
        ? `О ${(stats.bytes / 1024 / 1024).toFixed(1)} МБ · `
        : `О ${(stats.bytes / 1024 / 1024 / 1024).toFixed(2)} ГБ · `;
  return (
    <>
      <h2 className="page-heading">{'История диалогов'}</h2>
      <div className="card">
        <Row
          title={'Локальный кеш'}
          detail={
            'Прочитанная история хранится на этом компьютере. При следующем открытии загружаются только новые сообщения.'
          }
        >
          <span className="setting-actions">
            <span className="setting-value">
              {size}
              {stats.sessions}
              {' разговоры'}
            </span>
            <button
              type="button"
              className="button"
              onClick={() => {
                client.resync();
                read();
              }}
            >
              {'Очистить'}
            </button>
          </span>
        </Row>
      </div>
    </>
  );
}

function General({
  client,
  browser,
  workspaceRoot,
  chooseWorkspace,
}: {
  client: ProxyClient;
  browser: boolean;
  workspaceRoot: string;
  chooseWorkspace: (reset: boolean) => void;
}) {
  const [closeToTray, setCloseToTray] = useState<boolean | null>(null);
  const { bypassPermissions } = usePrefs();
  useEffect(() => {
    void window.desktop?.windowSettings().then((values) => setCloseToTray(values.closeToTray));
  }, []);
  return (
    <Page title={'Общие'} intro={here(browser)}>
      {window.desktop && (
        <>
          <h2 className="page-heading">{'Окно'}</h2>
          <div className="card">
            <Row
              title={'Работать в фоне после закрытия окна'}
              detail={
                'Закрытие окна только получает трей, а задача продолжается как обычно; оно заканчивается, когда вы выбираете "Выход" в трее.'
              }
              help="background"
            >
              <Switch
                label={'Работать в фоне после закрытия окна'}
                checked={closeToTray ?? true}
                disabled={closeToTray === null}
                onChange={(value) => {
                  setCloseToTray(value);
                  void window.desktop!.setWindowSettings({ closeToTray: value });
                }}
              />
            </Row>
          </div>
          <h2 className="page-heading">{'Сессия'}</h2>
          <div className="card">
            <Row
              title={'Папка для сессий без проекта'}
              detail={
                <>
                  {
                    'Каждый новый сессия, не принадлежащий проекту, создаст здесь папку; существующие не останутся в покое.'
                  }
                  <code className="setting-path">{workspaceRoot}</code>
                </>
              }
            >
              <span className="setting-actions">
                <button type="button" className="button" onClick={() => chooseWorkspace(false)}>
                  {'Изменить'}
                </button>
                <button type="button" className="button" onClick={() => chooseWorkspace(true)}>
                  {'Сбросить настройки'}
                </button>
              </span>
            </Row>
          </div>
        </>
      )}
      <HistoryCacheCard client={client} />
      <h2 className="page-heading">{'Подтверждение действий'}</h2>
      <div className="card">
        <Row
          title={'Разрешить отключение проверок'}
          detail={
            'Добавляет режим «Без проверки разрешений»: действия выполняются без вопросов. Рекомендуется только на тестовом компьютере.'
          }
          help="permissions#bypass"
        >
          <Switch
            label={'Разрешить отключение проверок'}
            checked={bypassPermissions}
            onChange={(value) => setPrefs((prefs) => ({ ...prefs, bypassPermissions: value }))}
          />
        </Row>
      </div>
    </Page>
  );
}

function Appearance({ browser }: { browser: boolean }) {
  const { quota } = usePrefs();
  return (
    <Page title={'Оформление'} intro={here(browser)}>
      <ThemeSettings />
      {window.desktop && (
        <>
          <h2 className="page-heading">{'Поле ввода'}</h2>
          <div className="card">
            <Row
              title={'Отображение суммы рядом с полем ввода'}
              detail={
                'Какая часть 5-часовой и недельной квоты использована; нажмите на нее, чтобы открыть учетную запись и квоту'
              }
            >
              <Switch
                label={'Отображение суммы рядом с полем ввода'}
                checked={quota}
                onChange={(value) => setPrefs((prefs) => ({ ...prefs, quota: value }))}
              />
            </Row>
          </div>
        </>
      )}
      <TranscriptViewSettings />
      <ReplyStats />
      <SessionBarSettings />
    </Page>
  );
}

function ConnectionSettings({
  form,
  changeForm,
}: {
  form: ConnectionForm;
  changeForm: (values: Partial<ConnectionForm>) => void;
}) {
  const { connection } = usePrefs();
  return (
    <Page title={'Подключиться'} intro={here(false)}>
      <h2 className="page-heading">{'Войти'}</h2>
      <div className="card">
        <Row
          title={'Сохранить токен'}
          detail={
            'Учетные данные службы шифруются текущей системной учетной записью и сохраняются локально.'
          }
        >
          <Switch
            label={'Сохранить токен'}
            checked={form.remember}
            onChange={(remember) => changeForm({ remember, autoLogin: remember && form.autoLogin })}
          />
        </Row>
        <Row
          title={'Подключаться автоматически'}
          detail={'Авторизуйтесь непосредственно в этом сервисе при открытии программы'}
        >
          <Switch
            label={'Подключаться автоматически'}
            checked={form.autoLogin}
            onChange={(autoLogin) =>
              changeForm({ autoLogin, remember: autoLogin || form.remember })
            }
          />
        </Row>
      </div>
      <Connections />
      <SettingsHeading help="execution#waits">{'время ожидания соединения'}</SettingsHeading>
      <div className="card">
        {waitFields.map(({ step, title, detail }) => (
          <Row
            key={step}
            title={title}
            detail={`${detail}. По умолчанию ${connectionWaits[step]} секунд`}
          >
            <Seconds
              label={title}
              value={connection[step]}
              change={(seconds) =>
                setPrefs((prefs) => ({
                  ...prefs,
                  connection: { ...prefs.connection, [step]: seconds },
                }))
              }
            />
          </Row>
        ))}
        <Row
          title={'Сбросить настройки'}
          detail={
            'Оно вступит в силу при следующем подключении; нет необходимости менять, когда соединение нормальное.'
          }
        >
          <button
            type="button"
            className="button"
            disabled={waitFields.every(({ step }) => connection[step] === connectionWaits[step])}
            onClick={() => setPrefs((prefs) => ({ ...prefs, connection: connectionWaits }))}
          >
            {'Сбросить настройки'}
          </button>
        </Row>
      </div>
    </Page>
  );
}
function Notices() {
  const { notify } = usePrefs();
  const set = (values: Partial<typeof notify>) =>
    setPrefs((prefs) => ({ ...prefs, notify: { ...prefs.notify, ...values } }));
  return (
    <Page
      title={'Уведомления'}
      intro={
        'Когда окно закрыто в трее или не на переднем плане, используйте системные уведомления, чтобы напомнить вам о том, что вам нужно знать; щелкните уведомление, чтобы вернуться к соответствующему сессии. Разговор, который вы смотрите, не будет напоминаться повторно.'
      }
    >
      <div className="card">
        <Row
          title={'Включить уведомления'}
          detail={
            'После закрытия системные уведомления не будут появляться и записываться в список уведомлений.'
          }
        >
          <Switch
            label={'Включить уведомления'}
            checked={notify.enabled}
            onChange={(enabled) => set({ enabled })}
          />
        </Row>
        <Row
          title={'звуковой сигнал'}
          detail={
            'Воспроизведение звука системного уведомления при появлении системного уведомления.'
          }
        >
          <Switch
            label={'звуковой сигнал'}
            checked={notify.sound}
            disabled={!notify.enabled}
            onChange={(sound) => set({ sound })}
          />
        </Row>
      </div>
      <h2 className="page-heading">{'О чем стоит напомнить'}</h2>
      <div className="card">
        {kinds.map(({ key, title, detail }) => (
          <Row key={key} title={title} detail={detail}>
            <Switch
              label={title}
              checked={notify[key]}
              disabled={!notify.enabled}
              onChange={(value) => set({ [key]: value })}
            />
          </Row>
        ))}
      </div>
      {window.desktop && (
        <button
          type="button"
          className="button"
          onClick={() =>
            void window.desktop!.notify({
              title: 'Уведомление о тестировании',
              body: 'Уведомления работают нормально.',
              sessionId: null,
              silent: !notify.sound,
              always: true,
            })
          }
        >
          {'Отправить тестовое уведомление'}
        </button>
      )}
    </Page>
  );
}

function About({
  version,
  service,
  adapterName,
  updates,
  showNotes,
}: {
  version: string;
  service: string | null;
  adapterName: string;
  updates: MenuItem[];
  showNotes: (version: string) => void;
}) {
  return (
    <Page title={'О приложении и обновления'}>
      <div className="card">
        <Row title={'Версия клиента'}>
          <span className="setting-actions">
            <span className="setting-value">{version || 'Портал разработки браузеров'}</span>
            {version && (
              <button type="button" className="button" onClick={() => showNotes(version)}>
                {'Что нового в этой версии'}
              </button>
            )}
          </span>
        </Row>
        <Row title={'Версия сервера'}>
          <span className="setting-value">{service ?? 'Неизвестно'}</span>
        </Row>
        <Row title={'Режим работы'}>
          <span className="setting-value">{adapterName}</span>
        </Row>
      </div>
      <h2 className="page-heading">{'Обновить'}</h2>
      <div className="card">
        <Row
          title={'Версии клиента и сервера должны совпадать'}
          detail={
            selfUpdating
              ? 'Сервер следует за страницей выпуска; установочный пакет клиента предоставляется подключенным сервером. Вы также можете загрузить его со страницы выпуска GitHub на странице входа в систему, а затем перезаписать и обновить после проверки.'
              : 'Сервер следует за страницей выпуска; клиент в этой системе необходимо обновить вручную: скачать установочный пакет той же версии, что и сервер, установить его и заменить старую версию'
          }
        >
          <span className="setting-actions">
            {updates.map((item) => (
              <button
                type="button"
                className="button"
                key={item.label}
                disabled={item.disabled}
                onClick={item.run}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
            {!selfUpdating && project.url ? (
              <button
                type="button"
                className="button"
                onClick={() =>
                  void window.desktop!.openExternal(
                    service
                      ? `${project.url}/releases/tag/v${service}`
                      : `${project.url}/releases/latest`,
                  )
                }
              >
                {'Открыть страницу релизов'}
              </button>
            ) : (
              updates.length === 0 && (
                <span className="setting-value">{'Доступных обновлений нет'}</span>
              )
            )}
          </span>
        </Row>
      </div>
      {window.desktop && (
        <>
          <h2 className="page-heading">{'устранение неполадок'}</h2>
          <div className="card">
            <Row
              title={'Журнал подключений'}
              detail={
                'Когда каждое соединение установлено, отключено и причина, оно существует локально, без учетных данных и разговоров. Полезно, когда соединение прерывается без причины'
              }
            >
              <button
                type="button"
                className="button"
                onClick={() => void window.desktop!.openLogs()}
              >
                {'Открыть папку журналов'}
              </button>
            </Row>
            <Row
              title={'Инструменты разработчика'}
              detail={
                'Проверьте сообщение об ошибке при сообщении о проблемах с интерфейсом. Там вы можете видеть беседу, не вставляйте в нее код по чужим запросам.'
              }
            >
              <button
                type="button"
                className="button"
                onClick={() => void window.desktop!.openDevTools()}
              >
                {'Открыть инструменты разработчика'}
              </button>
            </Row>
          </div>
        </>
      )}
      {project.url && (
        <button type="button" className="button" onClick={openProject}>
          <GithubMark />
          {'Домашняя страница проекта · '}
          {project.name}
        </button>
      )}
    </Page>
  );
}

// Settings in one place, sorted by where they are kept: this computer, the service, or Claude Code's own files on the
// cloud host.
export default function SettingsPage({
  client,
  section,
  indexOnly = false,
  go,
  native,
  account,
  form,
  changeForm,
  workspaceRoot,
  chooseWorkspace,
  version,
  service,
  adapterName,
  updates,
  showNotes,
  back,
  disconnect,
  browser = false,
  here,
}: {
  // This computer as the service lists it, with the shells it runs Claude's scripts in. A Windows one has a page for
  // the shell Claude should prefer.
  here?: ConnectedDevice;
  // Given before a connection exists: only this computer's own settings are shown, and this leaves them.
  back?: () => void;
  disconnect?: () => void;
  browser?: boolean;
  client: ProxyClient;
  section: Section;
  indexOnly?: boolean;
  go: (section: Section) => void;
  native: boolean;
  // The account page is rendered by the caller, which owns its data.
  account: ReactNode;
  form: ConnectionForm;
  changeForm: (values: Partial<ConnectionForm>) => void;
  workspaceRoot: string;
  chooseWorkspace: (reset: boolean) => void;
  version: string;
  service: string | null;
  adapterName: string;
  updates: MenuItem[];
  showNotes: (version: string) => void;
}) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  // Before a connection only this computer's; in a browser no computer's own nor Claude Code's files; the service's
  // where there is one to keep them. A page with nothing to set where it is shown is not listed.
  const shown = sections
    .map((item) =>
      browser && item.id === 'account'
        ? {
            ...item,
            name: 'Расход лимитов подписки',
            words:
              'Квота использования подписки Периодическая статистика Сброс Квота автоматического чтения',
          }
        : item,
    )
    .filter(
      (item) =>
        (!back || item.group === 'Этот компьютер') &&
        (item.id !== 'connection' || window.desktop) &&
        (item.id !== 'install' ||
          (browser && /Android.*Mobile|iPhone|iPod/i.test(navigator.userAgent))) &&
        (!browser || !['context', 'claude', 'instructions'].includes(item.id)) &&
        (item.id !== 'account' || native || !browser) &&
        (item.id !== 'context' || native) &&
        (item.id !== 'shell' || (native && !browser && !!here && platformOf(here) === 'win32')) &&
        (item.id !== 'web' || native || browser) &&
        `${item.name} ${item.words}`.toLowerCase().includes(term),
    );
  return (
    <>
      <aside className="sidebar">
        <div className="sidebar-brand">
          {back && (
            <IconButton title={'Назад к подключению'} onClick={back}>
              <ArrowLeft />
            </IconButton>
          )}
          <span className="brand">{back ? 'Настройки компьютера' : 'Настройки'}</span>
          {!back && (
            <HelpLink
              article="settings"
              title={'Установите, как группировать и чем управляет каждая страница.'}
            />
          )}
        </div>
        <label className="session-search">
          <Search />
          <input
            aria-label={'Поиск настроек'}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={'Поиск'}
          />
        </label>
        <nav className="session-list" aria-label={'Разделы настроек'}>
          {shown.map((item, index) => (
            <div key={item.id}>
              {item.group !== shown[index - 1]?.group && (
                <div className="list-heading">{item.group}</div>
              )}
              <button
                type="button"
                className="side-action"
                aria-current={!indexOnly && item.id === section ? 'page' : undefined}
                onClick={() => go(item.id)}
              >
                <item.icon />
                {item.name}
              </button>
            </div>
          ))}
          {shown.length === 0 && <p className="list-empty">{'Настройки не найдены'}</p>}
        </nav>
        {disconnect && (
          <button
            type="button"
            className="side-action settings-logout mobile-only"
            onClick={disconnect}
          >
            <LogOut />
            {browser ? 'Выйти из аккаунта' : 'Отключиться'}
          </button>
        )}
      </aside>
      <main className="workspace">
        <PageHelp.Provider value={back ? null : (pageHelp[section] ?? 'settings')}>
          {indexOnly ? null : section === 'account' ? (
            account
          ) : section === 'claude' ? (
            native ? (
              <SettingsPanel client={client} />
            ) : (
              <Page
                title={'Настройки CLI'}
                intro={
                  'Для автономного моделирования не существует параметра Claude Code; измените его здесь после подключения к удаленному агенту.'
                }
              />
            )
          ) : section === 'instructions' ? (
            native ? (
              <GlobalInstructions client={client} />
            ) : (
              <Page
                title={'Глобальные инструкции'}
                intro={
                  'Для автономного моделирования не существует глобального описания; измените его здесь после подключения к удаленному агенту.'
                }
              />
            )
          ) : section === 'context' ? (
            <Page title={'Контекст и кеш'} intro={everyDevice}>
              <IdleCompactionSettings client={client} />
            </Page>
          ) : section === 'shell' && here ? (
            <Page title="Shell" intro={thisDevice}>
              <ShellSettings client={client} here={here} />
            </Page>
          ) : section === 'web' ? (
            <Page title={'Доступ через браузер'} intro={everyDevice}>
              <WebAccessSettings client={client} browser={browser} connectionUrl={form.url} />
            </Page>
          ) : section === 'install' && browser ? (
            <InstallAppSettings />
          ) : section === 'general' ? (
            <General
              client={client}
              browser={browser}
              workspaceRoot={workspaceRoot}
              chooseWorkspace={chooseWorkspace}
            />
          ) : section === 'appearance' ? (
            <Appearance browser={browser} />
          ) : section === 'connection' ? (
            <ConnectionSettings form={form} changeForm={changeForm} />
          ) : section === 'notifications' ? (
            <Notices />
          ) : section === 'shortcuts' ? (
            <ShortcutSettings />
          ) : (
            <About
              version={version}
              service={service}
              adapterName={adapterName}
              updates={updates}
              showNotes={showNotes}
            />
          )}
        </PageHelp.Provider>
      </main>
    </>
  );
}
