// Making a formatter costs far more than using one, and every message shown asks for its time.
const clock = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const day = new Intl.DateTimeFormat('ru-RU', { month: 'numeric', day: 'numeric' });
const dayOfYear = new Intl.DateTimeFormat('ru-RU', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const whole = new Intl.DateTimeFormat('ru-RU', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZoneName: 'short',
});

export function messageTime(at: string, now = new Date()) {
  const date = new Date(at);
  if (!Number.isFinite(date.getTime())) return null;
  const today = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const label = today
    ? 'Сегодня'
    : date.toDateString() === yesterday.toDateString()
      ? 'Вчера'
      : (date.getFullYear() !== now.getFullYear() ? dayOfYear : day).format(date);
  return { short: `${label} ${clock.format(date)}`, full: whole.format(date) };
}
