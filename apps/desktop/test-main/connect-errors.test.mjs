import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  channelFailure,
  componentFailure,
  unsupportedShell,
  controlFailure,
  missingComponent,
} from '../electron/connect-errors.mjs';

const failure = (code, message = '') => Object.assign(new Error(message), { code });

test('a failed control connection says which step failed and what to check', () => {
  const target = 'cloud.example:8443';
  assert.match(
    controlFailure(failure('ENOTFOUND'), target),
    /Доменное имя cloud\.example.*не может быть разрешено/,
  );
  assert.match(
    controlFailure(failure('ECONNREFUSED'), target),
    /cloud\.example:8443 Соединение отклонено/,
  );
  assert.match(
    controlFailure(failure('ETIMEDOUT'), target),
    /Время.*истекло[\s\S]*группа безопасности облака/,
  );
  assert.match(controlFailure(new Error('Connection timed out'), target), /Время.*истекло/);
  assert.match(controlFailure(failure('DEPTH_ZERO_SELF_SIGNED_CERT'), target), /отпечаток SHA256/);
  assert.match(controlFailure(failure('ERR_TLS_CERT_ALTNAME_INVALID'), target), /имени хоста/);
  assert.match(controlFailure(failure('CERT_HAS_EXPIRED'), target), /истек/);
  assert.match(controlFailure(failure('EPROTO'), target), /TLS/);
  assert.match(
    controlFailure(new Error('Unexpected server response: 502'), target),
    /502.*не запущен/,
  );
  assert.match(controlFailure(new Error('Unexpected server response: 404'), target), /WebSocket/);
  assert.match(
    controlFailure(new Error('Unexpected server response: 429'), target),
    /слишком много/,
  );
  // The system proxy is named when the connection went through it, and blamed when it refused.
  const proxy = { host: '127.0.0.1', port: 7890 };
  assert.match(
    controlFailure(failure('ETIMEDOUT'), target, proxy),
    /системный агент 127\.0\.0\.1:7890/,
  );
  assert.match(
    controlFailure(new Error('Proxy refused the connection: HTTP/1.1 403'), target, proxy),
    /Системный прокси-сервер +127\.0\.0\.1:7890.*отказался перенаправить/,
  );
  assert.match(
    controlFailure(failure('ESOMETHING'), target),
    /Невозможно подключиться к cloud\.example:8443（ESOMETHING）/,
  );
});

test('a component that stopped is named, with the reason it gave', () => {
  assert.match(
    componentFailure('cc-desk-tunnel: sshd.exe exited 255\n', true),
    /sshd\.exe\).*завершила работу.*Код выхода 255/,
  );
  // Windows would not start the program: 225 is its code for a file held to be malware.
  assert.match(
    componentFailure('cc-desk-tunnel: cannot start sshd.exe error 225\n', true),
    /sshd\.exe.*Windows.*безопасности[\s\S]*Историю защиты/,
  );
  assert.match(
    componentFailure('cc-desk-tunnel: cannot start sshd.exe error 193\n', true),
    /Невозможно запустить \(системная ошибка 193\)[\s\S]*переустановите/,
  );
  // Nothing said: early on that is what a quarantine looks like, later it is not.
  assert.match(componentFailure('', true), /Не удалось запустить[\s\S]*Историю защиты/);
  assert.match(componentFailure('', false), /завершила работу/);
  // What it printed before it stopped is shown instead of a guess.
  assert.match(
    componentFailure(
      '/path/sshd_config line 20: Bad configuration option: X\ncc-desk-tunnel: sshd.exe exited 255\n',
      true,
    ),
    /завершила работу \(Код выхода 255\)\. *\nВывод: \/path\/sshd_config line 20: Bad configuration option: X$/,
  );
  assert.match(
    componentFailure('Exception calling "Run": access denied\n', true),
    /не запустилась\.\nВывод: Exception calling "Run": access denied$/,
  );
  assert.match(
    unsupportedShell('C:\\Windows\\System32\\bash.exe'),
    /^Оболочкой по умолчанию этой машины OpenSSH является C:\\Windows\\System32\\bash\.exe[\s\S]*DefaultShell/,
  );
  assert.match(missingComponent('sshd.exe'), /Не найден компонент sshd\.exe/);
});

test('an execution channel that never got ready says what stood in the way', () => {
  const target = 'cloud.example:8443';
  // Channel connections could not be opened: the cause is the one a control connection would have reported.
  const limited = channelFailure(45, new Error('Unexpected server response: 429'), target, null);
  assert.match(limited, /^Канал выполнения не был готов в течение 45 секунд\.\n.*слишком много/);
  assert.match(limited, /одновременных соединений/);
  assert.equal(limited.split('\n').length, 3);
  assert.match(
    channelFailure(45, failure('ECONNRESET'), target, { host: '10.0.0.1', port: 8080 }),
    /Соединение.*было прервано/,
  );
  // They were opened, or none was ever asked for: the probe command itself went unanswered.
  assert.match(
    channelFailure(60, undefined, target, null),
    process.platform === 'win32' ? /60 секунд[\s\S]*компьютер или сеть/ : /60 секунд[\s\S]*shell/,
  );
});
