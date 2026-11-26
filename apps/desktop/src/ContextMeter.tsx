import { useEffect, useRef, useState } from 'react';
import type { NativeMetrics } from '@cc-desk-tunnel/protocol';
import { usePopover } from './usePopover.ts';

// The native summary names its categories in English, and a newer CLI gives each a stable id as well; the common ones
// are translated, any other is shown as it came.
const categoryIds: Record<string, string> = {
  system_prompt: 'Слово системной подсказки',
  system_tools: 'системные инструменты',
  mcp_instructions: 'Описание МКП',
  mcp_tools: 'Инструменты MCP',
  custom_agents: 'Пользовательский агент',
  memory_files: 'файл памяти',
  skills: 'Навыки',
  messages: 'Сообщение разговора',
};
const categoryNames: Record<string, string> = {
  'System prompt': 'Слово системной подсказки',
  'System tools': 'системные инструменты',
  'MCP server instructions': 'Описание МКП',
  'MCP tools': 'Инструменты MCP',
  'Custom agents': 'Пользовательский агент',
  'Memory files': 'файл памяти',
  Skills: 'Навыки',
  Messages: 'Сообщение разговора',
};

// What the used part of the window is made of: a bar filled by the categories in proportion to each other, and a line
// per category. Free space is left out (the card already gives the remainder), and so are the compaction buffer and
// tools loaded on demand.
function ContextBreakdown({ context }: { context: NonNullable<NativeMetrics['context']> }) {
  const used = context.categories.filter((item) => item.kind === 'used' && item.tokens > 0);
  const total = used.reduce((sum, item) => sum + item.tokens, 0);
  if (!total) return null;
  const label = ({ id, name }: (typeof used)[number]) =>
    (id && categoryIds[id]) ?? categoryNames[name] ?? name;
  const size = (tokens: number) => `${tokens.toLocaleString('ru-RU')} tok`;
  return (
    <div className="context-breakdown">
      <div className="context-breakdown-bar" aria-hidden="true">
        {used.map((item, index) => (
          <span
            key={item.id ?? item.name}
            className={`part-${index % 6}`}
            style={{ width: `${(item.tokens / total) * 100}%` }}
          />
        ))}
      </div>
      <ul>
        {used.map((item, index) => (
          <li key={item.id ?? item.name}>
            <i className={`part-${index % 6}`} aria-hidden="true" />
            <span>{label(item)}</span>
            <b>{size(item.tokens)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// How full the context window is, drawn as a ring that changes colour as it runs out. In the input box's toolbar,
// hovering or focusing it opens the figures. In the strip under the input box it comes with its percentage and,
// like the other parts of the strip, opens a card when clicked.
export default function ContextMeter({
  metrics,
  withPercent = false,
}: {
  metrics: NativeMetrics | null;
  withPercent?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const popover = usePopover();
  useEffect(() => {
    if (withPercent) return;
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setHovered(false);
    };
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setHovered(false);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [withPercent]);
  const context = metrics?.context;
  const used = context ? Math.min(100, Math.max(0, context.percentage)) : 0;
  const level = !context ? 'unknown' : used >= 90 ? 'full' : used >= 70 ? 'high' : 'ok';
  const ring = (
    <svg className={`context-ring ${level}`} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" pathLength={100} />
      <circle
        className="context-ring-used"
        cx="10"
        cy="10"
        r="7.5"
        pathLength={100}
        strokeDasharray={`${used} 100`}
      />
    </svg>
  );
  if (withPercent) {
    const rows = context
      ? [
          ['Б/у', `${context.usedTokens.toLocaleString('ru-RU')} tok`],
          ['Окно', `${context.windowTokens.toLocaleString('ru-RU')} tok`],
          ['Осталось', `${Math.max(0, 100 - context.percentage)}%`],
          ['Модель', context.model],
        ]
      : [];
    return (
      <div className="session-bar-part context" ref={popover.container}>
        <button
          type="button"
          aria-label={'контекстное окно'}
          aria-expanded={popover.open}
          onClick={() => popover.setOpen((value) => !value)}
        >
          {ring}
          {context && <span>{context.percentage}%</span>}
        </button>
        {popover.open && (
          <div
            className="turn-stats-card"
            role="dialog"
            aria-label={'контекстное окно'}
            ref={popover.card}
          >
            <header>
              {ring}
              <strong>{'контекстное окно'}</strong>
              {context && <b>{context.percentage}%</b>}
            </header>
            {context ? (
              <>
                <dl>
                  {rows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <ContextBreakdown context={context} />
                <p>
                  {new Date(context.measuredAt).toLocaleTimeString('ru-RU')}
                  {' · Родное резюме'}
                </p>
              </>
            ) : (
              <p>{metrics?.errors?.context ?? 'Ждите родного состояния'}</p>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <div
      className="context-control"
      ref={container}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className="icon-button context-button"
        aria-label={'контекстное окно'}
        aria-expanded={hovered}
        title={context ? `Контекст ${context.percentage}%` : 'контекстное окно'}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onClick={() => setHovered(true)}
      >
        {ring}
      </button>
      {hovered && (
        <div className="context-tooltip" role="tooltip">
          <strong>{'контекстное окно'}</strong>
          {context ? (
            <>
              <span>
                {context.percentage}
                {'% использовано (осталось '}
                {Math.max(0, 100 - context.percentage)}%）
              </span>
              <span>
                {context.usedTokens.toLocaleString()} / {context.windowTokens.toLocaleString()}{' '}
                tokens
              </span>
              <small>
                {new Date(context.measuredAt).toLocaleTimeString('ru-RU')}
                {' · Родное резюме'}
              </small>
            </>
          ) : (
            <span>{metrics?.errors?.context ?? 'Ждите родного состояния'}</span>
          )}
        </div>
      )}
    </div>
  );
}
