import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, ListChecks, Maximize2, Pencil, Undo2 } from 'lucide-react';
import { PLAN_LIMIT } from '@cc-desk-tunnel/protocol';
import type { PlanMode } from '@cc-desk-tunnel/protocol';
import { CopyButton } from './copy.tsx';
import { IconButton, Modal } from './ui.tsx';
import { modeNames } from './modes.ts';

const RichText = lazy(() => import('./RichText.tsx'));
const Rich = ({ text }: { text: string }) => (
  <Suspense fallback={<p className="plan-loading">{text}</p>}>
    <RichText text={text} />
  </Suspense>
);

// What the user said in sending a plan back, as the service passed it on to Claude.
const FEEDBACK = 'Their feedback:\n';
export function feedbackOf(output?: string) {
  const at = output?.indexOf(FEEDBACK) ?? -1;
  return at < 0 ? '' : output!.slice(at + FEEDBACK.length).trim();
}

// The modes a plan approved may be carried out in, as Claude Code's own plan approval offers them.
const choices: { mode: PlanMode; detail: string }[] = [
  {
    mode: 'auto',
    detail: 'Определите риск по Claude Code и спрашивайте только при необходимости.',
  },
  {
    mode: 'acceptEdits',
    detail: 'Редактирование файлов проходит напрямую, и команды по-прежнему задаются первыми.',
  },
  { mode: 'default', detail: 'Спрашивайте перед редактированием файлов и выполнением команд.' },
];

export type PlanOutcome =
  // Not decided yet, and not here: in another window, or by whoever runs the session.
  | { kind: 'waiting' }
  | { kind: 'approved'; mode?: PlanMode; edited?: boolean }
  | { kind: 'returned'; feedback: string }
  // The run ended before it was decided.
  | { kind: 'open' };
export type PlanDecide = {
  busy: boolean;
  // The mode offered first: the one the session was in before it went into plan mode.
  mode: PlanMode;
  approve: (mode: PlanMode, edited?: string) => void;
  keepPlanning: (feedback: string) => void;
};

const outcomeText = (outcome: PlanOutcome) =>
  outcome.kind === 'approved'
    ? [
        'Утверждено',
        ...(outcome.mode ? [modeNames[outcome.mode]] : []),
        ...(outcome.edited ? ['Модифицированный'] : []),
      ].join(' · ')
    : outcome.kind === 'returned'
      ? 'Вернулся, продолжайте планировать'
      : outcome.kind === 'open'
        ? 'Не обработано'
        : 'Ожидание одобрения';

// Claude's plan, read as a document: shown in part with the rest a click away, read whole in a window of its own,
// copied as written. Until it is decided here it is carried out in a mode chosen, as written or as changed here, or
// sent back to be planned further with what to change; afterwards it says how it was decided.
export default function PlanCard({
  plan,
  file,
  outcome,
  decide,
  folded = false,
}: {
  plan: string;
  file?: string;
  outcome?: PlanOutcome;
  decide?: PlanDecide;
  // Shown by its heading alone, as in a turn that is over.
  folded?: boolean;
}) {
  const [open, setOpen] = useState(!folded);
  const [whole, setWhole] = useState(false);
  const [long, setLong] = useState(false);
  const [reading, setReading] = useState(false);
  // The mode chosen here; until then the one offered, which the session may report only after the card is shown.
  const [chosen, setMode] = useState<PlanMode | null>(null);
  const mode = chosen ?? decide?.mode ?? 'auto';
  const [editing, setEditing] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  // Long enough to be cut short: measured again as its text is laid out, which the Markdown, loaded late, changes.
  useLayoutEffect(() => {
    const element = body.current;
    if (!element || whole) return;
    const measure = () => setLong(element.scrollHeight > element.clientHeight + 4);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [plan, open, editing, whole]);
  const name = file?.split(/[\\/]/).at(-1);
  const busy = !!decide?.busy;
  return (
    <section
      className={`plan-card${outcome?.kind === 'returned' ? ' returned' : ''}`}
      aria-label={'План для Claude'}
    >
      <header className="plan-heading">
        {decide ? (
          <span className="plan-title">
            <ListChecks />
            <span>{'план'}</span>
            {name && <small title={file}>{name}</small>}
          </span>
        ) : (
          <button
            type="button"
            className="plan-title"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <ListChecks />
            <span>{'план'}</span>
            {name && <small title={file}>{name}</small>}
          </button>
        )}
        {outcome && <span className={`plan-outcome ${outcome.kind}`}>{outcomeText(outcome)}</span>}
        <span className="plan-tools">
          <CopyButton text={editing ?? plan} label={'Копировать план'} />
          <IconButton title={'Читать в полноэкранном режиме'} onClick={() => setReading(true)}>
            <Maximize2 />
          </IconButton>
        </span>
      </header>
      {open &&
        (editing !== null ? (
          <textarea
            className="plan-editor"
            aria-label={'Изменить план'}
            value={editing}
            maxLength={PLAN_LIMIT}
            disabled={busy}
            onChange={(event) => setEditing(event.target.value)}
          />
        ) : (
          <>
            <div
              ref={body}
              className={`plan-body message-content${whole ? ' whole' : long ? ' clipped' : ''}`}
              data-search-content
            >
              <Rich text={plan} />
            </div>
            {(long || whole) && (
              <button
                type="button"
                className="plan-more"
                onClick={() => setWhole((value) => !value)}
              >
                {whole ? <ChevronUp /> : <ChevronDown />}
                {whole ? 'Свернуть' : 'Развернуть полный текст'}
              </button>
            )}
          </>
        ))}
      {open && outcome?.kind === 'returned' && outcome.feedback && (
        <p className="plan-feedback">
          {'Ваше мнение:'}
          {outcome.feedback}
        </p>
      )}
      {decide && returning !== null && (
        <form
          className="plan-return"
          onSubmit={(event) => {
            event.preventDefault();
            decide.keepPlanning(returning.trim());
          }}
        >
          <textarea
            aria-label={'Где изменить'}
            placeholder={
              'Расскажите, что нужно изменить. Claude продолжит планирование в соответствии с вашим мнением (вам не обязательно его заполнять)'
            }
            value={returning}
            maxLength={PLAN_LIMIT}
            disabled={busy}
            autoFocus
            onChange={(event) => setReturning(event.target.value)}
          />
          <div className="approval-actions">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setReturning(null)}
            >
              {'Отмена'}
            </button>
            <button type="submit" className="button primary" disabled={busy}>
              <Undo2 />
              {'Вернитесь и продолжите планирование'}
            </button>
          </div>
        </form>
      )}
      {decide && returning === null && (
        <div className="plan-decide">
          <div
            className="plan-modes"
            role="radiogroup"
            aria-label={'Режим утверждения во время исполнения'}
          >
            <span className="plan-modes-label">{'При выполнении'}</span>
            {choices.map((choice) => (
              <button
                type="button"
                role="radio"
                key={choice.mode}
                aria-checked={mode === choice.mode}
                title={choice.detail}
                className="stat-chip"
                disabled={busy}
                onClick={() => setMode(choice.mode)}
              >
                {modeNames[choice.mode]}
              </button>
            ))}
          </div>
          <div className="approval-actions">
            {editing === null ? (
              <>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setReturning('')}
                >
                  <Undo2 />
                  {'Продолжить планирование'}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    setOpen(true);
                    setEditing(plan);
                  }}
                >
                  <Pencil />
                  {'Изменить план'}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => decide.approve(mode)}
                >
                  <Check />
                  {'Начать выполнение'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  {'Отменить изменение'}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || !editing.trim()}
                  onClick={() =>
                    decide.approve(mode, editing.trim() === plan.trim() ? undefined : editing)
                  }
                >
                  <Check />
                  {'Выполнить согласно пересмотренному плану'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {reading && (
        <Modal title={name ? `План · ${name}` : 'план'} onClose={() => setReading(false)}>
          <div className="plan-reader message-content">
            <Rich text={editing ?? plan} />
          </div>
        </Modal>
      )}
    </section>
  );
}
