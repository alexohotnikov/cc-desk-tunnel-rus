import { useEffect, useState } from 'react';
import {
  UserRound,
  RefreshCw,
  LogIn,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  ListOrdered,
  KeyRound,
  LoaderCircle,
} from 'lucide-react';
import type {
  AccountState,
  AccountQuota,
  NativeCapabilities,
  UsageSummary,
} from '@cc-desk-tunnel/protocol';
import UsagePanel, { dollars, quotaName, tokens } from './UsagePanel.tsx';
import type { ProxyClient } from './client.ts';
import { IconButton, Page, Row, Switch } from './ui.tsx';
import { setPrefs, usePrefs } from './prefs.ts';
import { copyText } from './copy.tsx';
import HelpLink from './HelpLink.tsx';

// What the date a stored claude.ai sign-in ends means for the user. Renewing the access token does not move it; the
// CLI starts warning ten days before it.
function loginExpiry(expiresAt: string, now = Date.now()) {
  const days = Math.ceil((Date.parse(expiresAt) - now) / 86_400_000);
  if (days <= 0)
    return (
      <span className="error-text">
        {
          'Возможно, срок действия истек; когда запросы начинают давать сбой, выйдите из системы и снова войдите в систему'
        }
      </span>
    );
  if (days <= 10)
    return (
      <span className="error-text">
        {'Примерно '}
        {days}
        {' дн. до окончания авторизации. Затем потребуется войти заново'}
      </span>
    );
  return `Срок его действия истекает примерно через ${days} дней, но на самом деле это может произойти на несколько дней раньше.`;
}

export default function AccountPanel({
  client,
  account: state,
  capabilities,
  quota,
  refreshing,
  disabled,
  error,
  refresh,
  usageOnly = false,
  quotaUnavailable,
}: {
  client: ProxyClient;
  account: AccountState | null;
  capabilities: NativeCapabilities | null;
  quota: AccountQuota | null;
  refreshing: boolean;
  disabled: boolean;
  error: string | null;
  refresh: () => void;
  usageOnly?: boolean;
  quotaUnavailable?: string;
}) {
  const account = capabilities?.account;
  const { quotaReads } = usePrefs();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [code, setCode] = useState('');
  // A code handed to the official command, until it answers: a new link, an end, or something to say.
  const [codeSent, setCodeSent] = useState(false);
  useEffect(() => setCodeSent(false), [state?.login?.url, state?.notice]);
  const [token, setToken] = useState('');
  const [tokenOpen, setTokenOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [copied, setCopied] = useState(false);
  const signedOut = state?.loggedIn === false;
  const usesToken = state?.authMethod === 'oauth_token';
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [log, setLog] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void client.fetch({ type: 'usage.summary' }).then(
      (result) => {
        if (current) setSummary(result);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [client, quota?.rateLimits?.measuredAt, log]);
  if (log && !usageOnly)
    return <UsagePanel client={client} summary={summary} initial={log} back={() => setLog(null)} />;
  async function act(command: Parameters<ProxyClient['request']>[0]) {
    setFailure(null);
    setWorking(true);
    try {
      await client.request(command);
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Не удалось выполнить действие.');
      return false;
    } finally {
      setWorking(false);
    }
  }
  return (
    <Page
      title={usageOnly ? 'Расход лимитов подписки' : 'Аккаунт и лимиты'}
      label={usageOnly ? 'Расход лимитов подписки' : 'Данные аккаунта'}
      intro={
        !usageOnly &&
        'Учетная запись для входа в облако Claude Code и официальная квота подписки прочитаны.'
      }
      actions={
        <IconButton
          title={usageOnly ? 'Обновить расход лимитов' : 'Обновить данные аккаунта'}
          className={usageOnly ? 'quota-page-refresh' : undefined}
          disabled={disabled}
          onClick={refresh}
        >
          <RefreshCw className={refreshing ? 'spinning' : ''} />
        </IconButton>
      }
    >
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {!usageOnly && (
        <div className="card account-card">
          <div className="account-identity">
            <div className="account-avatar">
              <UserRound />
            </div>
            <div>
              <h2>
                {signedOut
                  ? 'Вход не выполнен'
                  : usesToken
                    ? 'Setup token настроен'
                    : (state?.email ?? account?.email ?? 'Claude Code')}
              </h2>
              <p>
                {signedOut
                  ? 'Cloud Claude Code еще не вошел в систему'
                  : usesToken
                    ? 'Действителен ли токен, зависит от фактического результата запроса.'
                    : (state?.subscriptionType ??
                      account?.subscriptionType ??
                      'Информация об аккаунте еще не прочитана')}
              </p>
            </div>
            {signedOut && !state.login && !tokenOpen && (
              <div className="account-login-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={working}
                  onClick={() => {
                    void act({ type: 'account.login' });
                  }}
                >
                  <LogIn />
                  {working ? 'Получение ссылки…' : 'Войти через браузер'}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={working}
                  onClick={() => setTokenOpen(true)}
                >
                  <KeyRound />
                  {'Войти с setup token'}
                </button>
              </div>
            )}
            {state?.loggedIn && !confirmLogout && (
              <button
                type="button"
                className="button secondary"
                disabled={working}
                onClick={() => setConfirmLogout(true)}
              >
                <LogOut />
                {'Выйти из аккаунта'}
              </button>
            )}
          </div>
          {(failure ?? state?.notice) && (
            <p className="error-text" role="alert">
              {failure ?? state?.notice}
            </p>
          )}
          {signedOut && !state.login && !tokenOpen && (
            <p className="muted">
              {
                'Токен установки может не предоставлять информацию об учетной записи, полную квоту подписки и информацию об истечении срока действия; его необходимо регенерировать или заменить после истечения срока годности.'
              }
            </p>
          )}
          {state?.loggedIn && confirmLogout && (
            <div className="account-confirm" role="group" aria-label={'Подтвердить выход'}>
              <p>
                {usesToken
                  ? 'При выходе будет удален токен настройки, сохраненный на сервере, и очищены собственные учетные данные для входа; записи сессий сохраняются. Это не отменяет использование токена где-либо еще.'
                  : 'После выхода из системы учетные данные для входа в облако будут удалены официальным CLI, а запись сессии сохранится; вам нужно снова войти в систему, чтобы использовать его снова.'}
              </p>
              <button
                type="button"
                className="button secondary"
                disabled={working}
                onClick={() => setConfirmLogout(false)}
              >
                {'Отмена'}
              </button>
              <button
                type="button"
                className="button danger"
                disabled={working}
                onClick={() => {
                  void act({ type: 'account.logout' }).then(() => setConfirmLogout(false));
                }}
              >
                <LogOut />
                {'Выйти из аккаунта'}
              </button>
            </div>
          )}
          {signedOut && tokenOpen && !state.login && (
            <form
              className="account-login setup-token-login"
              aria-label={'Использовать setup token'}
              onSubmit={(event) => {
                event.preventDefault();
                void act({ type: 'account.token', token: token.trim() }).then((saved) => {
                  if (saved) {
                    setToken('');
                    setTokenOpen(false);
                  }
                });
              }}
            >
              <p>
                {
                  'У вас еще нет токена? На сервере запущен официальный установочный токен, который автоматически сохраняется и используется после завершения авторизации браузера.'
                }
              </p>
              <button
                type="button"
                className="button secondary"
                disabled={working}
                onClick={() => {
                  void act({ type: 'account.login', method: 'setup-token' }).then((started) => {
                    if (started) {
                      setToken('');
                      setTokenOpen(false);
                    }
                  });
                }}
              >
                <ExternalLink />
                {working ? 'Получение ссылки…' : 'Создать setup token'}
              </button>
              <p>{'Уже есть токен? Вставь его ниже и сохрани.'}</p>
              <input
                type="password"
                aria-label="Setup token"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                maxLength={8192}
                required
              />
              <p className="muted">
                {
                  'Токен сохраняется только на стороне сервера. Информация об учетной записи и полная квота подписки могут быть не считаны; после истечения срока действия токена или его отзыва необходимо выйти и перенастроить его.'
                }
              </p>
              <div className="account-login-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={working}
                  onClick={() => {
                    setToken('');
                    setTokenOpen(false);
                    setFailure(null);
                  }}
                >
                  {'Отмена'}
                </button>
                <button className="button primary" disabled={working || !token.trim()}>
                  <Check />
                  {working ? 'Сохранение…' : 'Сохранить и использовать'}
                </button>
              </div>
            </form>
          )}
          {signedOut && state.login && (
            <form
              className="account-login"
              aria-label={'Войти в аккаунт Claude'}
              onSubmit={(event) => {
                event.preventDefault();
                void act({ type: 'account.code', code: code.trim() }).then((sent) => {
                  setCode('');
                  setCodeSent(sent);
                });
              }}
            >
              {state.login.method === 'setup-token' && (
                <p>
                  {
                    'Токен установки генерируется через сервер; он будет автоматически сохранен после завершения авторизации и отображен один раз для копирования.'
                  }
                </p>
              )}
              <p>
                <strong>1</strong>
                {'Открой официальную страницу авторизации в браузере и войди в аккаунт.'}
              </p>
              <div className="account-login-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    if (window.desktop)
                      void window.desktop
                        .openExternal(state.login!.url)
                        .catch(() => setFailure('Невозможно открыть браузер, скопируйте ссылку.'));
                    else window.open(state.login!.url, '_blank', 'noopener');
                  }}
                >
                  <ExternalLink />
                  {'Открыть страницу авторизации'}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    void copyText(state.login!.url).then(
                      () => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      },
                      () => setFailure('Не удалось скопировать. Попробуй ещё раз.'),
                    );
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? 'Скопировано' : 'Копировать ссылку'}
                </button>
              </div>
              <p>
                <strong>2</strong>
                {'Вставь сюда код, который появится в конце авторизации.'}
              </p>
              <input
                aria-label={'Код авторизации'}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                autoComplete="off"
                required
              />
              <div className="account-login-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={working}
                  onClick={() => {
                    void act({ type: 'account.cancel' });
                  }}
                >
                  {'Отмена'}
                </button>
                <button className="button primary" disabled={working || codeSent || !code.trim()}>
                  {codeSent ? <LoaderCircle className="spinning" /> : <Check />}
                  {codeSent ? 'Подтверждение…' : 'Завершить вход'}
                </button>
              </div>
            </form>
          )}
          <Row title={'Способ входа'}>
            <span className="setting-value">
              {signedOut
                ? 'Вход не выполнен'
                : usesToken
                  ? 'Setup token'
                  : state?.authMethod === 'claude.ai'
                    ? 'Авторизация через браузер'
                    : (state?.authMethod ?? 'Данные не получены')}
            </span>
          </Row>
          <Row title={'Организация'}>
            <span className="setting-value">
              {usesToken ? 'Токен не предоставлен' : (account?.organization ?? 'Не предусмотрено')}
            </span>
          </Row>
          <Row title={'Сервис модели'}>
            <span className="setting-value">
              {account?.apiProvider === 'firstParty'
                ? 'Anthropic'
                : (account?.apiProvider ?? 'Данные не получены')}
            </span>
          </Row>
          <Row title={'Источник авторизации'}>
            <span className="setting-value">
              {usesToken
                ? 'Setup token'
                : (account?.tokenSource ?? account?.apiKeySource ?? 'Не предусмотрено')}
            </span>
          </Row>
          {state?.loggedIn && state.loginExpiresAt && (
            <Row title={'Срок действия авторизации'} detail={loginExpiry(state.loginExpiresAt)}>
              <span className="setting-value">
                {new Date(state.loginExpiresAt).toLocaleDateString('ru-RU')}
              </span>
            </Row>
          )}
        </div>
      )}
      {!usageOnly && (
        <div className="page-heading account-section-title">
          <h2>
            {'Расход лимитов подписки'}
            <HelpLink article="quota" title={'Как считаются лимиты и как их экономить'} />
          </h2>
          <button type="button" className="button secondary" onClick={() => setLog('today')}>
            <ListOrdered />
            {'Журнал запросов'}
          </button>
        </div>
      )}
      <div className={`card account-card${usageOnly ? ' quota-card' : ''}`}>
        {quota?.rateLimits?.available ? (
          <div className="quota-list">
            {quota.rateLimits.windows.map((window, index) => (
              <div className="quota-row" key={`${window.name}:${index}`}>
                <div>
                  <strong>{quotaName(window.name) ?? window.name}</strong>
                  <span>
                    {window.utilization == null
                      ? 'Использование не предусмотрено'
                      : `Использовано ${window.utilization}% · Осталось ${Math.max(0, 100 - window.utilization)}%`}
                  </span>
                </div>
                {window.utilization != null && (
                  <progress max={100} value={Math.min(100, window.utilization)} />
                )}
                <small>
                  {window.resetsAt
                    ? `Сброс: ${new Date(window.resetsAt).toLocaleString('ru-RU')}`
                    : 'Время сброса не указано'}
                </small>
                {(() => {
                  const period = summary?.windows.find((item) => item.name === window.name);
                  if (!period) return null;
                  const text = (
                    <>
                      {'За этот период: '}
                      {period.requests.toLocaleString('ru-RU')}
                      {' запросов · '}{' '}
                      {tokens(
                        period.inputTokens +
                          period.outputTokens +
                          period.cacheReadTokens +
                          period.cacheCreationTokens,
                      )}{' '}
                      {'жетоны · эквивалент '}
                      {dollars(period.costUsd)}
                    </>
                  );
                  return usageOnly ? (
                    <span className="quota-period">{text}</span>
                  ) : (
                    <button
                      type="button"
                      className="quota-period"
                      title={'Посмотреть журнал вызовов этого цикла'}
                      onClick={() => setLog(window.name)}
                    >
                      {text}
                    </button>
                  );
                })()}
              </div>
            ))}
            {!quota.rateLimits.windows.length && (
              <p className="muted">{'Собственный интерфейс не возвращает окно квоты.'}</p>
            )}
            <p className="account-updated">
              {quota.rateLimits.measuredAt &&
                `Обновлено: ${new Date(quota.rateLimits.measuredAt).toLocaleTimeString('ru-RU')}`}
            </p>
          </div>
        ) : (
          <p className="muted">
            {quota?.error ??
              quotaUnavailable ??
              (quota?.rateLimits
                ? 'Для текущего аккаунта не предусмотрена квота подписки'
                : 'Ожидание чтения собственной квоты')}
          </p>
        )}
        <Row
          title={'Квота считывается каждую минуту во время работы.'}
          detail={
            'Каждый сессия и каждое устройство разделяют это чтение; после закрытия записывается только сумма, включенная в ответ, а обновление выше читается как обычно.'
          }
        >
          <Switch
            label={'Квота считывается каждую минуту во время работы.'}
            checked={quotaReads}
            onChange={(value) => setPrefs((prefs) => ({ ...prefs, quotaReads: value }))}
          />
        </Row>
      </div>
    </Page>
  );
}
