import { useState } from 'react';
import { ChevronRight, Copy } from 'lucide-react';
import type { WebCertificateState } from '@cc-desk-tunnel/protocol';
import { IconButton } from './ui.tsx';
import { copyText } from './copy.tsx';
import { proxyCertificateName, proxyConfiguration, proxyUpstream } from './reverse-proxy.ts';

export default function ReverseProxyHelp({
  connectionUrl,
  domain,
  path,
  certificate,
}: {
  connectionUrl: string;
  domain: string;
  path: string;
  certificate: WebCertificateState | null;
}) {
  const [kind, setKind] = useState<'nginx' | 'caddy'>('nginx');
  const [upstream, setUpstream] = useState(() => proxyUpstream(connectionUrl));
  const [serverName, setServerName] = useState(() =>
    proxyCertificateName(connectionUrl, certificate),
  );
  const [trustFile, setTrustFile] = useState('/etc/cc-desk-tunnel/upstream.pem');
  const [copyState, setCopyState] = useState({ config: '', message: '' });
  let config = '';
  let error = '';
  try {
    config = proxyConfiguration(kind, { domain, path, upstream, serverName, trustFile });
  } catch (reason) {
    error = reason instanceof Error ? reason.message : 'Пожалуйста, проверьте конфигурацию.';
  }
  async function copy() {
    try {
      await copyText(config);
      setCopyState({ config, message: 'Конфигурация скопирована.' });
    } catch {
      setCopyState({
        config,
        message: 'Не удалось скопировать. Выберите конфигурацию ниже, чтобы скопировать вручную.',
      });
    }
  }
  return (
    <details className="web-proxy-help">
      <summary>
        {'Пример настройки обратного прокси '}
        <ChevronRight />
      </summary>
      <div className="web-proxy-fields">
        <p className="muted">
          {
            'Сначала сохраните имя домена доступа, путь и IP-адрес обратного прокси-сервера, а затем разверните конфигурацию на обратном прокси-сервере. Следующие поля используются только для создания примеров и не изменяют сервер.'
          }
        </p>
        <label>
          {'Восходящий адрес HTTPS'}
          <input
            value={upstream}
            onChange={(event) => setUpstream(event.target.value)}
            placeholder="https://127.0.0.1:8787"
            spellCheck={false}
          />
          <small className="muted">
            {
              'Заполнено в соответствии с текущим подключением; пожалуйста, проверьте внутренний адрес, доступный машине, предотвращающей генерацию, чтобы избежать ввода нового доменного имени и возникновения циклической переадресации.'
            }
          </small>
        </label>
        <label>
          {'Контрольное имя сертификата восходящего потока'}
          <input
            value={serverName}
            onChange={(event) => setServerName(event.target.value)}
            spellCheck={false}
          />
          <small className="muted">
            {
              'Должно совпадать с именем DNS в восходящем сертификате SAN; самоподпись развертывания по умолчанию — cc-desk-tunnel.local.'
            }
          </small>
        </label>
        <label>
          {'Надежные файлы PEM'}
          <input
            value={trustFile}
            onChange={(event) => setTrustFile(event.target.value)}
            spellCheck={false}
          />
          <small className="muted">
            {
              'Укажите путь к файлу на машине создания. При самоподписании используется сам сертификат; Сертификаты, подписанные центром сертификации, используют соответствующий файл доверия корневого центра сертификации.'
            }
          </small>
        </label>
        <details className="web-proxy-trust">
          <summary>{'Как подготовить файл доверия'}</summary>
          <p className="muted">
            {
              'Надежно копирует общедоступный сертификат с компьютера развертывания без копирования закрытого ключа. Самозаверяющее развертывание Docker по умолчанию может экспортировать следующие файлы: Если каталог данных или сертификат были изменены, используйте настоящие файлы.'
            }
          </p>
          <pre>
            <code>
              openssl x509 -in /srv/cc-desk-tunnel/tls/control.crt -out upstream.pem{'\n'}openssl
              x509 -in upstream.pem -noout -ext subjectAltName -fingerprint -sha256
            </code>
          </pre>
          <p className="muted">
            {
              'После проверки отпечатков SHA-256 соединений SAN и рабочего стола безопасно скопируйте upstream.pem по указанному выше пути и позвольте процессу антигенерации прочитать его. Отпечатки пальцев используются только для проверки и не могут заменить файлы PEM. После обновления самозаверяющего сертификата необходимо синхронизировать файл доверия.'
            }
          </p>
        </details>
        <div className="web-proxy-toolbar">
          <div className="segmented" aria-label={'Программное обеспечение для обратного прокси'}>
            {(['nginx', 'caddy'] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={kind === value}
                onClick={() => {
                  setKind(value);
                }}
              >
                {value === 'nginx' ? 'NGINX' : 'Caddy'}
              </button>
            ))}
          </div>
          <IconButton
            title={'Копирование конфигурации антигенерации'}
            disabled={!config}
            onClick={() => void copy()}
          >
            <Copy />
          </IconButton>
        </div>
        {error ? (
          <p className="muted">{error}</p>
        ) : (
          <pre aria-label={'Конфигурация против генерации'}>
            <code>{config}</code>
          </pre>
        )}
        {config && copyState.config === config && <small role="status">{copyState.message}</small>}
        <p className="muted">
          {kind === 'nginx'
            ? 'Замените сертификат доменного имени и путь к закрытому ключу, выполните nginx -t и перезагрузите компьютер.'
            : 'Caddy управляет сертификатами общедоступных доменных имен; выполните caddy validate --config Caddyfile и затем перезагрузите компьютер.'}
          {
            'В примере сохраняется путь доступа и проверяется восходящий сертификат без отключения проверки TLS. Добавляйте в список доверия только фактический исходный IP-адрес машины, препятствующей генерации.'
          }
        </p>
      </div>
    </details>
  );
}
