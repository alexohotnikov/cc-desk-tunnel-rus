import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { PROTOCOL_HISTORY, PROTOCOL_VERSION } from '@cc-desk-tunnel/protocol';
import { certificateMatches, connectService } from './proxy-bridge.mjs';

// Has a service older than this client, which refuses it at sign-in, upgrade itself the way its own clients
// do: sign in with the protocol version of its release, ask it to check for the newest release and install
// it, and follow its progress until it restarts. Resolves to the version installed. `confirm`, given the version found,
// can decline the install. An error says why in its `code` where there is nothing to do: `current` (no newer
// release), `manual` (the release needs the server's image updated), `declined`, `busy` (sessions at work, which
// `force` upgrades past on a service of FORCED_UPGRADE_SINCE or later).
function open(address, fingerprint, resolveProxy) {
  return new WebSocket(address, {
    createConnection: (_options, created) => {
      connectService(address, { fingerprint }, resolveProxy).then(
        (socket) => created(null, socket),
        created,
      );
    },
  });
}

// What a service says to this client at sign-in, asked over a connection that ends at once: `ready` when it would
// take it, or its refusal for the version, with the client release it holds and how far it has fetched that one;
// `unreachable` when it does not answer, as while it restarts. The sign-in window follows a service this way while
// it fetches this client's installer, or restarts after its own upgrade.
export function probeService({ url, fingerprint, token, deviceName }, options = {}) {
  const address = new URL(url);
  const remote = options.open?.() ?? open(address, fingerprint, options.resolveProxy);
  return new Promise((resolve) => {
    const end = (result) => {
      clearTimeout(timer);
      remote.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => end({ status: 'unreachable' }), options.timeoutMs ?? 10_000);
    remote.on('open', () => {
      if (
        fingerprint &&
        !certificateMatches(remote._socket.getPeerCertificate().fingerprint256, fingerprint)
      )
        end({
          status: 'failed',
          error:
            'Отпечатки сертификатов службы не совпадают; учетные данные службы не были отправлены.',
        });
      else
        remote.send(
          JSON.stringify({ type: 'auth', protocolVersion: PROTOCOL_VERSION, token, deviceName }),
        );
    });
    remote.on('message', (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString('utf8'));
      } catch {
        return end({ status: 'unreachable' });
      }
      if (message.type === 'ready') end({ status: 'ready' });
      else if (message.type === 'connection.error' && message.code === 'version_mismatch')
        end({
          status: 'refused',
          service: message.service ?? null,
          release: message.client?.version ?? null,
          preparing: message.preparing
            ? message.preparing.size
              ? message.preparing.received / message.preparing.size
              : 0
            : null,
        });
      else if (message.type === 'connection.error')
        end({ status: 'failed', error: message.message ?? 'Сервер отказал в соединении.' });
    });
    remote.on('close', () => end({ status: 'unreachable' }));
    remote.on('error', () => end({ status: 'unreachable' }));
  });
}

export function upgradeService(
  { url, fingerprint, token, deviceName, service, force },
  options = {},
) {
  const protocolVersion = Object.entries(PROTOCOL_HISTORY).findLast(
    ([release]) => release.localeCompare(service, undefined, { numeric: true }) <= 0,
  )?.[1];
  if (!protocolVersion)
    return Promise.reject(
      new Error(
        `Сервер ${service} слишком старый. Пожалуйста, повторно запустите команду установки на сервере для обновления (см. «Быстрый старт» в README проекта).`,
      ),
    );
  const address = new URL(url);
  const remote = options.open?.() ?? open(address, fingerprint, options.resolveProxy);
  const send = (message) => remote.send(JSON.stringify({ requestId: randomUUID(), ...message }));
  return new Promise((resolve, reject) => {
    const end = (error, version, code) => {
      remote.close();
      if (error) reject(Object.assign(new Error(error), code ? { code } : {}));
      else resolve(version);
    };
    remote.on('open', () => {
      if (
        fingerprint &&
        !certificateMatches(remote._socket.getPeerCertificate().fingerprint256, fingerprint)
      )
        end(
          'Отпечатки сертификатов службы не совпадают; учетные данные службы не были отправлены.',
        );
      else remote.send(JSON.stringify({ type: 'auth', protocolVersion, token, deviceName }));
    });
    // Read as plain JSON: the frames are those of an older release.
    remote.on('message', (raw) => {
      const message = JSON.parse(raw.toString('utf8'));
      if (message.type === 'connection.error' || (message.type === 'response' && !message.ok))
        end(
          message.message ?? 'Сервер отклонил обновление.',
          undefined,
          message.code === 'native_busy' ? 'busy' : undefined,
        );
      // An upgrade already under way is only followed.
      else if (message.type === 'ready' && message.update?.state !== 'installing')
        send({ type: 'service.update.check' });
      else if (message.type === 'service.update') {
        options.onUpdate?.(message);
        if (message.state === 'available')
          Promise.resolve(options.confirm?.(message.latest) ?? true).then(
            (yes) =>
              yes
                ? send({
                    type: 'service.update.install',
                    version: message.latest,
                    ...(force ? { force: true } : {}),
                  })
                : end('Сервер не был обновлен.', undefined, 'declined'),
            (error) => end(error.message, undefined, 'declined'),
          );
        else if (message.state === 'restarting') end(null, message.latest);
        else if (message.state === 'failed') end(message.detail ?? 'Не удалось обновить сервер.');
        else if (message.state === 'manual')
          end(
            `Серверу ${message.latest} требуется обновление образа. Выполни на сервере sudo cc-desk-tunnel upgrade. Если в старой установке этой команды нет, повторно запусти установщик.`,
            undefined,
            'manual',
          );
        else if (message.state === 'idle')
          end('На сервере не обнаружено обновленной официальной версии.', undefined, 'current');
      }
    });
    remote.on('close', () =>
      end(
        'Соединение с сервером потеряно; подключитесь позже, чтобы проверить, было ли оно обновлено.',
      ),
    );
    remote.on('error', (error) => end(`Невозможно подключиться к серверу: ${error.message}.`));
  });
}
