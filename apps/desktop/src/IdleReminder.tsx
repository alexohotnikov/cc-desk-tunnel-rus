import { useEffect, useState } from 'react';
import { Hourglass, X } from 'lucide-react';
import type { IdleCompaction, SessionEvent } from '@cc-desk-tunnel/protocol';
import { idleReminder } from './idle.ts';
import { IconButton } from './ui.tsx';

const size = (tokens: number) => `${Math.round(tokens / 1000)}K tokens`;
const span = (minutes: number) =>
  minutes >= 60
    ? `${Math.floor(minutes / 60)} часов ${minutes % 60 ? ` ${minutes % 60} минут` : ''}`
    : `${minutes} минут`;

// Shown above the message box of the session being read; closing it hides it until the next turn.
export default function IdleReminder({
  events,
  settings,
  canCompact,
  compact,
  startFresh,
}: {
  events: SessionEvent[];
  settings: IdleCompaction | null;
  canCompact: boolean;
  compact: () => void;
  startFresh: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const reminder = idleReminder(events, settings, now);
  if (!reminder || closed.includes(reminder.key)) return null;
  return (
    <div className="elsewhere-bar idle-reminder" role="status">
      <Hourglass />
      {reminder.phase === 'before' ? (
        <p>
          {'Тайник чаевых ок. '}
          {reminder.minutes}{' '}
          {
            'Срок действия истекает через несколько минут. Сжатие чтения теперь кэшируется, что намного дешевле, чем сжатие по истечении срока действия (контекст прим. '
          }
          {size(reminder.tokens)}
          ）。
        </p>
      ) : (
        <p>
          {'Прошло много времени с последнего раунда '}
          {span(reminder.minutes)}
          {
            ', сообщая, что срок действия кеша истек: следующее сообщение будет перечитано за полную стоимость примерно'
          }{' '}
          {size(reminder.tokens)}
          {
            ' контекст. Для новых задач рекомендуется создать новый сессия (эквивалент /clear); если вы хотите продолжать делать это и хотите сэкономить немного денег, вы можете сначала переключиться на более дешевую модель сжатия, а затем вернуться к исходной модели.'
          }
        </p>
      )}
      {reminder.phase === 'before' ? (
        <button type="button" className="button primary" disabled={!canCompact} onClick={compact}>
          {'Теперь сожмите'}
        </button>
      ) : (
        <button type="button" className="button secondary" onClick={startFresh}>
          {'Новая сессия'}
        </button>
      )}
      <IconButton
        title={'Закрыть напоминание'}
        onClick={() => setClosed((keys) => [...keys, reminder.key])}
      >
        <X />
      </IconButton>
    </div>
  );
}
