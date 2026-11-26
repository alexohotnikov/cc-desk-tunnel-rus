import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export async function copyText(text: string) {
  if (window.desktop) await window.desktop.copyText(text);
  else await navigator.clipboard.writeText(text);
}

export function CopyButton({
  text,
  label = 'Копировать сообщение',
}: {
  text: string | (() => string);
  label?: string;
}) {
  const [status, setStatus] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="copy-button"
      aria-label={status || label}
      title={status || label}
      data-search-ignore
      onClick={async () => {
        try {
          await copyText(typeof text === 'function' ? text() : text);
          setStatus('Скопировано');
        } catch {
          setStatus('Не удалось скопировать. Попробуй ещё раз');
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setStatus(''), 2000);
      }}
    >
      {status === 'Скопировано' ? <Check /> : <Copy />}
      <span>{status || label}</span>
    </button>
  );
}
