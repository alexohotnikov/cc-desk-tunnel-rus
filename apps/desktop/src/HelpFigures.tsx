import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FolderOpen,
  Laptop,
  Monitor,
  Plus,
  Server,
  Smartphone,
  SquareTerminal,
  X,
} from 'lucide-react';
import type { Figure as Name } from './help-content.ts';
import { modes } from './PermissionMenu.tsx';

// Pictures for the help, drawn with the window's own colours and shapes so that they look like what the user will
// meet: the computers around the service, an approval card, the mode menu, a terminal. Names are the user's own
// where the window knows them.
export default function Figure({
  name,
  here,
  others,
  browser = false,
}: {
  name: Name;
  here: string;
  others: string[];
  browser?: boolean;
}) {
  const other = others[0] ?? 'другой компьютер';
  switch (name) {
    case 'map':
      return <DeviceMap here={browser ? null : here} others={others} />;
    case 'approval':
      return (
        <Approval
          tool="Bash"
          command="npm install --save-dev vitest"
          device={here}
          note={`Выполнить на ${here}`}
        />
      );
    case 'remote-approval':
      return (
        <Approval
          tool="Bash"
          command={`ssh device-${slug(other)}-pwsh  # Remove-Item .\\build -Recurse`}
          device={other}
          note={`Выполнить на ${other}`}
        />
      );
    case 'modes':
      return (
        <div className="fig fig-modes" aria-hidden="true">
          <p className="fig-menu-heading">{'Claude Code Как получить согласие перед операцией?'}</p>
          {modes.map(({ value, name: label, detail, icon: Icon }, index) => (
            <div className={`fig-mode${index === 0 ? ' current' : ''}`} key={value}>
              <Icon />
              <span>
                <strong>
                  {label}
                  {index === 0 && <em>{'По умолчанию'}</em>}
                </strong>
                <small>{detail}</small>
              </span>
              {index === 0 && <Check className="fig-mode-check" />}
            </div>
          ))}
        </div>
      );
    case 'terminal':
      return (
        <div className="fig fig-terminal" aria-hidden="true">
          <div className="fig-terminal-bar">
            <i />
            <i />
            <i />
            <span>{'терминал'}</span>
          </div>
          <pre>
            <span className="t-dim">PS D:\work\web-app&gt; </span>
            <span className="t-cmd">ccdt</span>
            {'\n'}
            <span className="t-dim">
              {'Веб-приложение проекта · Сессия «Восстановление страницы входа»'}
            </span>
            {'\n\n'}
            <span className="t-accent">✻</span> Claude Code
            {'\n'}
            <span className="t-dim">────────────────────────────────</span>
            {'\n'}
            <span className="t-you">{'> Затем добавьте тест страницы входа в систему'}</span>
            {'\n'}
            <span className="t-accent">●</span>
            {' Хорошо, давайте сначала посмотрим на существующие тесты…'}
          </pre>
        </div>
      );
    case 'agents':
      return (
        <div className="fig fig-agents" aria-hidden="true">
          <p className="fig-flow-label">{'Другие агенты назначают задачи Claude.'}</p>
          <div className="fig-flow">
            <div className="fig-box">
              <Code2 />
              <strong>{'Другие агенты · сценарии · редакторы'}</strong>
              <small>Codex、Gemini CLI、Zed……</small>
            </div>
            <div className="fig-arrow">
              <code>ccdt -p</code>
              <code>ccdt acp</code>
              <ArrowRight />
            </div>
            <div className="fig-box accent">
              <Server />
              <strong>{'Claude на сервере'}</strong>
              <small>{'Обычный разговор, вы можете увидеть его здесь'}</small>
            </div>
          </div>
          <p className="fig-flow-label">{'Claude звонит другим агентам'}</p>
          <div className="fig-flow">
            <div className="fig-box accent">
              <Server />
              <strong>Claude</strong>
              <small>{'в вашей сессии'}</small>
            </div>
            <div className="fig-arrow">
              <code>codex exec</code>
              <ArrowRight />
            </div>
            <div className="fig-box">
              <Bot />
              <strong>{'Агент командной строки на вашем компьютере'}</strong>
              <small>{'Единоразовое выполнение подзадач'}</small>
            </div>
          </div>
        </div>
      );
    case 'cache':
      return (
        <div className="fig fig-cache" aria-hidden="true">
          <div className="fig-cache-track">
            <span className="warm" />
            <span className="cold" />
            <i className="fig-cache-mark start" style={{ left: '0%' }} />
            <i className="fig-cache-mark compact" style={{ left: '60%' }} />
            <i className="fig-cache-mark expire" style={{ left: '72%' }} />
          </div>
          <div className="fig-cache-labels">
            <span style={{ left: '0%' }}>{'последнее сообщение'}</span>
            <span className="compact" style={{ left: '60%' }}>
              {'Простой в течение 50 минут · Автоматическое сжатие'}
            </span>
            <span className="expire" style={{ left: '72%' }}>
              {'Около 1 часа · Срок действия кэша истекает'}
            </span>
          </div>
          <p className="fig-cache-note">
            {
              'Для первого сообщения после истечения срока действия необходимо перечитать весь контекст за полную стоимость.'
            }
          </p>
        </div>
      );
    case 'quota':
      return (
        <div className="fig fig-quota" aria-hidden="true">
          <p className="fig-quota-title">
            {
              'Такое же использование включено в 5-часовую квоту (фактическое тестирование сообщества)'
            }
          </p>
          <div className="fig-quota-row">
            <span>
              <Monitor />
              {' графический клиент'}
            </span>
            <div className="fig-quota-bar">
              <i style={{ width: '84%' }} />
            </div>
            <b>{'Около 2×'}</b>
          </div>
          <div className="fig-quota-row">
            <span>
              <SquareTerminal /> ccdt
            </span>
            <div className="fig-quota-bar">
              <i className="lean" style={{ width: '42%' }} />
            </div>
            <b>1×</b>
          </div>
          <p className="fig-quota-note">{'Еженедельная квота не затрагивается.'}</p>
        </div>
      );
    case 'devices':
      return (
        <div className="fig fig-sidebar" aria-hidden="true">
          <div className="fig-side-row heading">
            <Laptop />
            <strong>{'Другие устройства'}</strong>
            <ChevronDown className="end" />
          </div>
          <div className="fig-side-row device">
            <ChevronDown />
            <span>{other}</span>
            <em className="online">{'В сети'}</em>
          </div>
          <div className="fig-side-row project hover">
            <FolderOpen />
            <span>{'папка проекта'}</span>
            <Plus className="end fig-pulse" />
          </div>
          <div className="fig-side-row session">{'его сессия'}</div>
          {others.slice(1, 3).map((name) => (
            <div className="fig-side-row device" key={name}>
              <ChevronRight />
              <span>{name}</span>
              <em className="online">{'В сети'}</em>
            </div>
          ))}
          {others.length > 3 && (
            <div className="fig-side-row device">
              <span className="fig-more">
                {'Также '}
                {others.length - 3}
                {' Тайвань'}
              </span>
            </div>
          )}
          <p className="fig-side-tip">
            {'Наведите курсор на точку проекта + и сессия будет выполнен на этом компьютере.'}
          </p>
        </div>
      );
  }
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'office-pc';

function Approval({
  tool,
  command,
  device,
  note,
}: {
  tool: string;
  command: string;
  device: string;
  note: string;
}) {
  return (
    <div className="fig fig-approval" aria-hidden="true">
      <div className="fig-approval-title">
        <SquareTerminal />
        {'Ожидание одобрения '}
        <code>{tool}</code>
        <span className="fig-device">
          <Laptop />
          {device}
        </span>
      </div>
      <div className="fig-approval-card">
        <div className="fig-approval-copy">
          <Copy />
          {'Копировать ввод инструмента'}
        </div>
        <code className="fig-approval-command">{command}</code>
        <div className="fig-approval-foot">
          <small>{note}</small>
          <span className="fig-pill">
            <X />
            {'отклонить'}
          </span>
          <span className="fig-pill solid">
            <Check />
            {'разрешить'}
          </span>
        </div>
      </div>
    </div>
  );
}

function DeviceMap({ here, others }: { here: string | null; others: string[] }) {
  const shown = others.slice(0, here ? 2 : 3);
  const more = others.length - shown.length;
  return (
    <div className="fig fig-map" aria-hidden="true">
      <div className="fig-map-server">
        <Server />
        <strong>{'твой сервер'}</strong>
        <small>{'Claude Code· Сеанс · Память · Учетная запись'}</small>
      </div>
      <div className="fig-map-wire">
        <span>{'зашифрованный канал'}</span>
      </div>
      <div className="fig-map-devices">
        {here && (
          <div className="fig-map-device here">
            <Monitor />
            <span>
              <strong>{here}</strong>
              <small>{'Этот компьютер · Проекты и команды здесь'}</small>
            </span>
          </div>
        )}
        {shown.map((name) => (
          <div className="fig-map-device" key={name}>
            <Laptop />
            <span>
              <strong>{name}</strong>
              <small>{'В сети'}</small>
            </span>
          </div>
        ))}
        {more > 0 && (
          <div className="fig-map-device more">
            <Laptop />
            <span>
              <strong>
                {'Также '}
                {more}
                {' Тайвань онлайн'}
              </strong>
            </span>
          </div>
        )}
        {shown.length === 0 && (
          <div className="fig-map-device ghost">
            <Laptop />
            <span>
              <strong>{'другой компьютер'}</strong>
              <small>{'Установите клиент и войдите на тот же сервер'}</small>
            </span>
          </div>
        )}
        <div className={`fig-map-device${here ? '' : ' here'}`}>
          <Smartphone />
          <span>
            <strong>{here ? 'Мобильный · Браузер' : 'этот браузер'}</strong>
            <small>{'Проверьте ход выполнения, одобрение и дополнительные инструкции.'}</small>
          </span>
        </div>
      </div>
    </div>
  );
}
