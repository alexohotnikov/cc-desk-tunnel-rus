import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FilePen,
  Hand,
  ListChecks,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import type { PermissionMode } from '@cc-desk-tunnel/protocol';
import { usePrefs } from './prefs.ts';
import { modeNames } from './modes.ts';
import HelpLink from './HelpLink.tsx';

// The modes are Claude Code's own; the lines under them say what each asks the user for.
type Mode = { value: PermissionMode; name: string; detail: string; icon: typeof Hand };
export const modes: Mode[] = [
  {
    value: 'auto',
    name: modeNames.auto,
    detail: 'Определите риск по Claude Code и спрашивайте только при необходимости.',
    icon: ShieldCheck,
  },
  {
    value: 'default',
    name: modeNames.default,
    detail: 'Спрашивайте перед редактированием файлов и выполнением команд.',
    icon: Hand,
  },
  {
    value: 'acceptEdits',
    name: modeNames.acceptEdits,
    detail: 'Редактирование файлов проходит напрямую, и команды по-прежнему задаются первыми.',
    icon: FilePen,
  },
  {
    value: 'plan',
    name: modeNames.plan,
    detail:
      'Просто изучите и запишите план, а затем принимайте меры только после того, как одобрите его.',
    icon: ListChecks,
  },
];
// Offered once the user allowed it in the settings, and chosen only after being told what it means.
const bypass: Mode = {
  value: 'bypassPermissions',
  name: modeNames.bypassPermissions,
  detail:
    'Больше никаких вопросов по поводу какой-либо операции, выполняйте ее на свой страх и риск.',
  icon: ShieldOff,
};

export default function PermissionMenu({
  mode,
  disabled,
  change,
}: {
  mode: PermissionMode;
  disabled: boolean;
  change: (mode: PermissionMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const allowed = usePrefs().bypassPermissions;
  // A session already in that mode shows it, whatever the setting says now.
  const offered = allowed || mode === bypass.value ? [...modes, bypass] : modes;
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
      setConfirming(false);
    };
  }, [open]);
  const current = offered.find((item) => item.value === mode)!;
  return (
    <div className="permission-control" ref={container}>
      <button
        type="button"
        className={
          mode === bypass.value ? 'chip danger' : mode === 'plan' ? 'chip planning' : 'chip'
        }
        aria-label={'Режим одобрения'}
        title={current.name}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <current.icon />
        <span>{current.name}</span>
        <ChevronDown />
      </button>
      {open && confirming && (
        <div
          className="permission-menu"
          role="alertdialog"
          aria-label={'Подтвердите разрешения на обход'}
        >
          <p className="menu-heading">{'Подтвердить обход разрешения?'}</p>
          <p className="permission-confirm">
            {
              'В этом сессии Claude больше не будет запрашивать разрешение на какие-либо действия, включая удаление файлов и выполнение произвольных команд на вашем компьютере, пока вы не переключитесь обратно в другой режим утверждения. Используйте его только в тех случаях, когда вы можете нести ответственность за последствия.'
            }
          </p>
          <div className="permission-confirm-actions">
            <button type="button" onClick={() => setConfirming(false)}>
              {'Отмена'}
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setOpen(false);
                change(bypass.value);
              }}
            >
              {'Без проверки разрешений'}
            </button>
          </div>
        </div>
      )}
      {open && !confirming && (
        <div className="permission-menu" role="menu" aria-label={'Режим одобрения'}>
          <p className="menu-heading">
            {'Claude Code Как получить согласие перед операцией?'}
            <HelpLink article="approval" title={'Как выбрать каждый режим'} />
          </p>
          {offered.map(({ value, name, detail, icon: Icon }) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={value === mode}
              aria-label={name}
              className={value === bypass.value ? 'danger' : undefined}
              key={value}
              onClick={() => {
                if (value === bypass.value && value !== mode) return setConfirming(true);
                setOpen(false);
                if (value !== mode) change(value);
              }}
            >
              <Icon />
              <span className="menu-label">
                {name}
                <small>{detail}</small>
              </span>
              {value === mode && <Check className="menu-check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
