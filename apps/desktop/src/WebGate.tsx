import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { WebLoginState } from '@cc-desk-tunnel/protocol';
import { browserLogin, browserLogout, browserSession } from './browser-api.ts';
import { App } from './App.tsx';

export function CertificateWarning() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const shell = element.closest<HTMLElement>('.shell');
    if (!shell) return;
    const observer = new ResizeObserver(() =>
      shell.style.setProperty(
        '--web-warning-height',
        `${element.getBoundingClientRect().height}px`,
      ),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <p ref={ref} className="web-trust-warning" role="note">
      <ShieldAlert aria-hidden="true" />
      {
        'Текущая служба использует самозаверяющий сертификат. Подтвердите, что адрес доступа заслуживает доверия. Рекомендуется импортировать формальный сертификат в «Настройки → Доступ через браузер» на рабочем столе или предоставить HTTPS через обратный прокси.'
      }
    </p>
  );
}
export default function WebGate() {
  const [session, setSession] = useState<WebLoginState | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const check = useCallback(async () => {
    const current = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const next = await browserSession();
      if (current === generation.current) setSession(next);
    } catch (error) {
      if (current === generation.current)
        setError(error instanceof Error ? error.message : 'Не удалось прочитать статус входа.');
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void check();
    return () => {
      generation.current++;
    };
  }, [check]);
  const expired = useCallback(() => {
    setSession((value) => (value ? { ...value, authenticated: false, session: undefined } : null));
    setPassword('');
    setCode('');
    setError('Вход завершен, пожалуйста, войдите снова.');
    void check();
  }, [check]);
  const logout = useCallback(async () => {
    try {
      await browserLogout();
      expired();
      setError('');
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : 'Не удалось выйти из системы, попробуйте еще раз.',
      );
    }
  }, [expired]);
  if (session?.authenticated)
    return <App browser={{ selfSigned: session.selfSigned, expired, logout }} />;
  return (
    <main className="web-login">
      <section className="web-login-body">
        <h1>CC Desk Tunnel</h1>
        <p className="muted">{'Войдите в рабочую среду сервера'}</p>
        {session?.selfSigned && <CertificateWarning />}
        {!session ? (
          <>
            <p role="status">{busy ? 'Подключение к сервису…' : error}</p>
            {!busy && (
              <button className="button" onClick={() => void check()}>
                {'Попробуйте еще раз'}
              </button>
            )}
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              const current = ++generation.current;
              setBusy(true);
              setError('');
              void browserLogin({ password, ...(session.totpEnabled ? { code } : {}) })
                .then(
                  (value) => {
                    if (current !== generation.current) return;
                    setPassword('');
                    setCode('');
                    setSession(value);
                  },
                  (error: unknown) => {
                    if (current === generation.current)
                      setError(
                        error instanceof Error ? error.message : 'Не удалось войти в систему.',
                      );
                  },
                )
                .finally(() => {
                  if (current === generation.current) setBusy(false);
                });
            }}
          >
            <label>
              {'Токен доступа к серверу'}
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={busy}
              />
            </label>
            {session.totpEnabled && (
              <label>
                {'Динамический код валидатора'}
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  disabled={busy}
                />
              </label>
            )}
            {!session.totpEnabled && (
              <p className="muted">
                {'Рекомендуется включить двухэтапную проверку аутентификатора.'}
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" disabled={busy}>
              {busy ? 'Войти...' : 'Войти'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
