import type { DeviceShell, NativeSettings } from '@cc-desk-tunnel/protocol';

// Settings described once for every client that shows them: the desktop and browser pages, and ccdt in a terminal.
// Nothing here draws; each client shows the same choices with the same words in its own way. A detail is one short
// line; what takes more words, and how settings work together, is in the help, at the place `help` names
// (an article of help-content.ts, or `article#heading`).

// How many seconds each step of connecting may take. The defaults suit most computers; a domain account whose
// domain controller is out of reach, or slow security software, can need more.
export type ConnectionWaits = { connect: number; ssh: number; ready: number };
export const connectionWaits: ConnectionWaits = { connect: 15, ssh: 10, ready: 45 };
export const waitRange = { min: 5, max: 600 };
export const waitFields: { step: keyof ConnectionWaits; title: string; detail: string }[] = [
  {
    step: 'connect',
    title: 'Подключение к серверу',
    detail: 'Установить сетевое соединение с сервером',
  },
  {
    step: 'ssh',
    title: 'Запуск локальной службы SSH',
    detail:
      'Если учетная запись домена не может подключиться к контроллеру домена или сканирование программного обеспечения безопасности происходит медленно, запуск займет больше времени.',
  },
  {
    step: 'ready',
    title: 'Готовность канала выполнения',
    detail:
      'Общее время от подключения к серверу до подключения к туннелю; как минимум на 35 секунд длиннее предыдущего пункта',
  },
];

// The service's idle compaction: what each value means and the choices offered for it.
export const idleCompactionFields = {
  enabled: {
    title: 'Автоматическое сжатие',
    detail:
      'Вступает в силу только для 1-часовых кэшированных сессий. Это значение по умолчанию для учетных записей подписки.',
  },
  afterMinutes: {
    title: 'Сколько времени нужно на холостом ходу перед сжатием?',
    detail:
      'Отсчет ведется с конца последнего раунда; когда автоматическое сжатие отключено, напоминание о конечной точке',
    options: [30, 40, 45, 50, 55],
  },
  minTokens: {
    title: 'контекст, по крайней мере',
    detail: 'Меньшие сессии не сжимаются и не выдаются оповещения',
    options: [50_000, 100_000, 150_000, 200_000, 300_000],
  },
};

// The shell Claude is told the user prefers for scripts on a Windows computer. The choice is kept by the service for
// this computer alone; Git Bash is offered once the computer has it.
export const shellField = {
  title: 'Предпочтительная оболочка',
  detail:
    'Если не указано, то он будет выбран Claude в соответствии с задачей; если выбрано, оно будет иметь только приоритет.',
  help: 'execution#shell',
  unset: 'Не указано',
  missing:
    'Git Bash не обнаружен: установите Git для Windows(https://git-scm.com/download/win) и повторно подключитесь, чтобы выбрать его.',
  options: [
    ['pwsh', 'PowerShell 7'],
    ['bash', 'Git Bash'],
  ] as [DeviceShell, string][],
};

export type CliKey = keyof NativeSettings;
export type CliValue = NativeSettings[CliKey];
// A setting is a switch (default / on / off), one of a few choices, or a line of text. Choices and text say
// how their value is written in the box and read back; an empty box is "unset".
export type CliField = { key: CliKey; title: string; detail: string; help?: string } & (
  | { kind: 'toggle'; unset: string }
  | { kind: 'choice'; unset: string; options: [string, string][]; read: (text: string) => CliValue }
  | {
      kind: 'text';
      placeholder: string;
      write: (value: CliValue) => string;
      read: (text: string) => CliValue;
    }
);
const sizes = (values: number[], current: unknown, name: (value: number) => string) =>
  [...new Set([...values, ...(typeof current === 'number' ? [current] : [])])]
    .sort((a, b) => a - b)
    .map((value): [string, string] => [String(value), name(value)]);
const tokens = (value: number) =>
  `${value >= 1_000_000 ? `${value / 1_000_000}M` : `${value / 1000}K`} tokens`;
const ttl: [string, string][] = [
  ['5m', '5 минут'],
  ['1h', '1 час'],
];

// The official CLI's settings in the order they are shown, under the heading they belong to.
export const cliSettingGroups = (
  values: NativeSettings,
): { name: string; fields: CliField[] }[] => [
  {
    name: 'Контекст и память',
    fields: [
      {
        key: 'autoCompactEnabled',
        kind: 'toggle',
        title: 'Автоматически сжимать контекст',
        detail: 'Автоматически подводить итоги и продолжать, когда контекст почти заполнен',
        unset: 'По умолчанию (вкл.)',
      },
      {
        key: 'autoCompactWindow',
        kind: 'choice',
        title: 'Окно автоматического сжатия',
        detail:
          'Когда контекст настолько велик, он будет сжат и не будет выходить за пределы окна самой модели.',
        help: 'context#window',
        unset: 'По умолчанию (авто)',
        options: sizes(
          [100_000, 200_000, 300_000, 400_000, 500_000, 750_000, 1_000_000],
          values.autoCompactWindow,
          tokens,
        ),
        read: Number,
      },
      {
        key: 'precomputeCompactionEnabled',
        kind: 'toggle',
        title: 'Заранее подготовьте сжатые резюме',
        detail:
          'Фон сначала вычисляет сводку, поэтому вам не придется ждать при сжатии; вам нужно включить автоматическое сжатие.',
        unset: 'По умолчанию (авто)',
      },
      {
        key: 'autoMemoryEnabled',
        kind: 'toggle',
        title: 'автоматическая память',
        detail: 'Claude Делайте заметки самостоятельно и запоминайте их для следующего занятия.',
        help: 'memory#auto',
        unset: 'По умолчанию (вкл.)',
      },
      {
        key: 'autoDreamEnabled',
        kind: 'toggle',
        title: 'Организуйте память в фоновом режиме',
        detail: 'Объединяйте и систематизируйте существующие воспоминания в свободное время',
        unset: 'По умолчанию (авто)',
      },
      {
        key: 'fileCheckpointingEnabled',
        kind: 'toggle',
        title: 'Контрольная точка файла',
        detail:
          'Сохраните снимок перед редактированием для /rewind для вызова; полезно только в ccdt',
        help: 'permissions#checkpoints',
        unset: 'По умолчанию (вкл.)',
      },
    ],
  },
  {
    name: 'Модель и квота',
    fields: [
      {
        key: 'alwaysThinkingEnabled',
        kind: 'toggle',
        title: 'Рассуждение',
        detail: 'Полезно только для старых моделей, новые модели всегда будут думать',
        help: 'model-settings#thinking',
        unset: 'По умолчанию (вкл.)',
      },
      {
        key: 'showThinkingSummaries',
        kind: 'toggle',
        title: 'показать мыслительный процесс',
        detail: 'Отображает сводку мыслей в разговоре без изменения их объема.',
        help: 'model-settings#thinking',
        unset: 'По умолчанию (выкл.)',
      },
      {
        key: 'fastMode',
        kind: 'toggle',
        title: 'Быстрый режим',
        detail:
          'Вывод происходит быстрее и дороже; с аккаунтов подписки взимается плата за дополнительное использование',
        help: 'model-settings#fast',
        unset: 'По умолчанию (выкл.)',
      },
      {
        key: 'fallbackModel',
        kind: 'text',
        title: 'Альтернативная модель',
        detail:
          'Используйте их по очереди, когда основная модель перегружена или недоступна; через запятую, до 3',
        help: 'model-settings#fallback',
        placeholder: 'Например сонет, хайку',
        write: (value) => (Array.isArray(value) ? value.join(', ') : ''),
        read: (text) => {
          const names = text.split(/[,，\s]+/).filter(Boolean);
          return names.length ? names.slice(0, 3) : null;
        },
      },
      {
        key: 'autoContinueAtUsageLimit',
        kind: 'toggle',
        title: 'Автоматически продолжать после исчерпания квоты',
        detail: 'Прежде чем продолжить, дождитесь сброса квоты; полезно только в ccdt',
        help: 'unattended#limit',
        unset: 'По умолчанию (вкл.)',
      },
      {
        key: 'switchModelsOnFlag',
        kind: 'toggle',
        title: 'Изменить модель при срабатывании перехвата безопасности',
        detail:
          'Когда запрос заблокирован, измените модель и продолжайте; если он закрыт, этот раунд заканчивается с ошибкой.',
        help: 'model-settings#fallback',
        unset: 'По умолчанию (вкл.)',
      },
      {
        key: 'promptCacheTtl',
        kind: 'choice',
        title: 'Подскажите продолжительность кэша',
        detail: 'Как долго хранить основной разговор в кэше',
        help: 'context#ttl',
        unset: 'По умолчанию (авто)',
        options: ttl,
        read: (text) => text as CliValue,
      },
      {
        key: 'subagentPromptCacheTtl',
        kind: 'choice',
        title: 'Продолжительность кэша приглашения подзадачи',
        detail: 'Запросы субагента, сжатия и т. д. вне основного диалога',
        unset: 'По умолчанию (авто)',
        options: ttl,
        read: (text) => text as CliValue,
      },
    ],
  },
  {
    name: 'поведение',
    fields: [
      {
        key: 'language',
        kind: 'text',
        title: 'Язык ответов',
        detail: 'Например, китайский, японский; оставление пустым определяется CLI',
        placeholder: '',
        write: (value) => (typeof value === 'string' ? value : ''),
        read: (text) => text || null,
      },
      {
        key: 'askUserQuestionTimeout',
        kind: 'choice',
        title: 'Когда никто не отвечает на вопрос',
        detail: 'Спросите, как долго ждать, прежде чем продолжить; полезно только в ccdt',
        help: 'unattended#question',
        unset: 'По умолчанию (подождать вечно)',
        options: [
          ['60s', 'Продолжить через 60 секунд'],
          ['5m', 'Продолжить через 5 минут'],
          ['10m', 'Продолжить через 10 минут'],
          ['never', 'продолжай ждать'],
        ],
        read: (text) => text as CliValue,
      },
      {
        key: 'bashOutputMaxChars',
        kind: 'choice',
        title: 'Верхний предел вывода команды',
        detail: 'Лишняя часть сохраняется в виде файла, Claude видит только начало',
        help: 'execution#output',
        unset: 'По умолчанию (30 КБ)',
        options: sizes(
          [10_000, 30_000, 60_000, 100_000, 128_000],
          values.bashOutputMaxChars,
          (value) => `${value / 1000}K символов`,
        ),
        read: Number,
      },
      {
        key: 'toolSearch',
        kind: 'toggle',
        title: 'Поиск инструмента',
        detail:
          'Пожалуйста, проверьте описание инструмента при его использовании и сохраните контекст при подключении к MCP.',
        help: 'execution#tools',
        unset: 'По умолчанию (авто)',
      },
      {
        key: 'enableArtifact',
        kind: 'toggle',
        title: 'Веб-страница артефакта',
        detail: 'Claude может публиковать документы и диаграммы на веб-страницах claude.ai.',
        unset: 'По умолчанию (авто)',
      },
    ],
  },
  {
    name: 'Разрешения',
    fields: [
      {
        key: 'denyInsteadOfPrompting',
        kind: 'toggle',
        title: 'Отказаться напрямую, не дожидаясь одобрения',
        detail:
          'Вызовы, требующие вашего одобрения, напрямую отклоняются, и все сессии больше не подлежат утверждению.',
        help: 'unattended#deny',
        unset: 'По умолчанию (выкл.)',
      },
      {
        key: 'blockWritesOutsideWorkingDirectories',
        kind: 'toggle',
        title: 'Запретить запись файлов за пределами рабочего каталога',
        detail:
          'Хотя инструмент записи файлов на сервере не может предотвратить внесение изменений в ваш компьютер.',
        help: 'permissions#writes',
        unset: 'По умолчанию (выкл.)',
      },
    ],
  },
  {
    name: 'Git',
    fields: [
      {
        key: 'attribution',
        kind: 'choice',
        title: 'Отправьте сообщение с PR',
        detail: 'По умолчанию к информации об отправке и описанию PR добавляется подпись Claude.',
        unset: 'По умолчанию (добавить подпись)',
        options: [['false', 'без подписи']],
        read: () => false,
      },
      {
        key: 'includeGitInstructions',
        kind: 'toggle',
        title: 'Встроенные инструкции по процессу подачи заявок и PR',
        detail:
          'Официальная подача и практика открытия PR; отключите их, следуя своему собственному процессу',
        unset: 'По умолчанию (вкл.)',
      },
    ],
  },
];
