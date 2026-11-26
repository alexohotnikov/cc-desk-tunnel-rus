// What to tell the user when a connection fails: what went wrong, in the first line, and what to check, in the
// lines after it. The causes are told apart by what the operating system, the TLS layer and the components report.

const securityHint =
  'Пожалуйста, проверьте «Историю защиты» Антивируса / Центра безопасности Windows: после проверки происхождения файла вы можете восстановить файл, помещенный в карантин, и установить исключение только для него перед повторным подключением. Подробности см. в разделе «Антивирусное программное обеспечение и SmartScreen» на главной странице проекта.';

// Whether a failed connection is the kind that a later attempt may get past: the way to the service was not
// there or broke. A certificate that is not the service's, or an address that is something else, is not.
export function passing(error) {
  const code = String(error?.code ?? '');
  const text = String(error?.message ?? '');
  return (
    [
      'ENOTFOUND',
      'EAI_AGAIN',
      'ECONNREFUSED',
      'ECONNRESET',
      'ECONNABORTED',
      'EPIPE',
      'ETIMEDOUT',
      'EHOSTUNREACH',
      'EHOSTDOWN',
      'ENETUNREACH',
      'ENETDOWN',
      'EADDRNOTAVAIL',
    ].includes(code) ||
    /timed out|socket hang up|^Proxy (refused|answer)|Unexpected server response: 50[234]/i.test(
      text,
    )
  );
}
// The control connection to `target` (host:port) failed with `error`; `proxy` is the system proxy it went through.
export function controlFailure(error, target, proxy) {
  const code = String(error?.code ?? '');
  const text = String(error?.message ?? '');
  const host = target.replace(/:\d+$/, '');
  const via = proxy
    ? `
Это соединение отправляется через системный агент ${proxy.host}:${proxy.port}. Пожалуйста, также подтвердите, что агент доступен.`
    : '';
  if (code === 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH')
    return 'История сессий превышает лимит приема WebSocket.';
  if (/\b429\b/.test(text))
    return 'Было слишком много неудачных попыток входа в систему. Сервер временно отклонил эту машину. Пожалуйста, повторите попытку позже.';
  if (/^Proxy (refused|answer)/.test(text))
    return `Системный прокси-сервер ${proxy ? ` ${proxy.host}:${proxy.port}` : ''} отказался перенаправить соединение на ${target}.
Проверьте настройки прокси-сервера Windows или добавьте адрес службы в список исключений прокси-сервера.`;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN')
    return `Доменное имя ${host} в адресе службы не может быть разрешено.
Проверьте, пожалуйста, правильно ли написан адрес и в порядке ли локальная сеть и DNS. ${via}`;
  if (code === 'ECONNREFUSED')
    return `${target} Соединение отклонено.
Возможно, сервер не запущен или порт в адресе не является управляющим портом сервера; пожалуйста, подтвердите, что nginx работает при регенерации через nginx. ${via}`;
  if (
    ['ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'EADDRNOTAVAIL'].includes(code) ||
    /timed out/i.test(text)
  )
    return `Время ожидания соединения ${target} истекло.
Проверьте, подключен ли сервер к сети, освободил ли брандмауэр сервера или группа безопасности облака этот порт и имеет ли локальная сеть доступ к нему. ${via}`;
  if (code === 'CERT_HAS_EXPIRED')
    return 'Срок действия сервисного сертификата истек.\nОбновите сертификат на сервере (команда сертификата сценария развертывания) и повторно подключитесь.';
  if (code === 'CERT_NOT_YET_VALID')
    return 'Сертификат обслуживания еще не действителен.\nПожалуйста, проверьте правильность системного времени на этом компьютере.';
  if (code === 'ERR_TLS_CERT_ALTNAME_INVALID')
    return `Сертификат службы не соответствует имени хоста ${host} в адресе.
Для подключения используйте доменное имя, соответствующее сертификату, или введите отпечаток сертификата, указанный во время установки, в «Отпечаток сертификата службы».`;
  if (
    [
      'DEPTH_ZERO_SELF_SIGNED_CERT',
      'SELF_SIGNED_CERT_IN_CHAIN',
      'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
      'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
    ].includes(code)
  )
    return 'Сертификат службы не выдан доверенным органом.\nПри использовании самозаверяющего сертификата вам необходимо ввести отпечаток SHA256, указанный во время установки, в «Отпечаток сертификата службы».';
  if (code === 'EPROTO' || code.startsWith('ERR_SSL_'))
    return `${target} не ответил TLS.
Адрес должен начинаться с wss:// и указывать на порт управления сервера. Пожалуйста, проверьте правильность заполнения порта. ${via}`;
  const status = /Unexpected server response: (\d+)/.exec(text)?.[1];
  if (status && ['502', '503', '504'].includes(status))
    return `Обратный прокси-сервер ${target} ответил на ${status}: Сервер за ним не запущен или недоступен.
Пожалуйста, проверьте на сервере, работает ли служба.`;
  if (status)
    return `${target} ответил на HTTP${status}, который не является входом для подключения этой службы.
Пожалуйста, проверьте адрес службы; проверьте, пересылается ли WebSocket(заголовок запроса на обновление), при подключении через nginx.`;
  if (code === 'ECONNRESET' || code === 'EPIPE' || /socket hang up/.test(text))
    return `Соединение с ${target} было прервано.
Обычно эта служба отсутствует на порту или сетевое устройство посередине прервало соединение; пожалуйста, проверьте адрес и повторите попытку. ${via}`;
  return `Невозможно подключиться к ${target}${code ? `（${code}）` : ''}.
Пожалуйста, проверьте адрес и сеть службы. ${via}`;
}

// The Windows error codes with which the system, or security software through it, refuses to start a program.
const blocked = new Set(['2', '5', '225', '1260', '4551']);

// The execution channel did not get ready within `seconds`, although the service accepted the sign-in and the
// local SSH service started. `error` is why the last channel connection to `target` could not be opened, if
// that is what stood in the way; `proxy` the system proxy in use.
export function channelFailure(seconds, error, target, proxy) {
  const head = `Канал выполнения не был готов в течение ${seconds} секунд.`;
  if (error)
    return `${head}
Токен сервера принят, но подключение канала выполнения не удалось: ${controlFailure(error, target, proxy).split('\n')[0]}
Управление и выполнение используют один адрес. Каждому SSH-подключению нужно отдельное соединение. Проверь ограничения одновременных соединений в обратном прокси, системном прокси и межсетевом экране.`;
  // Elsewhere the user's own shell runs the probe, whose startup scripts may take long.
  const slow =
    process.platform === 'win32'
      ? 'Когда ваш компьютер или сеть работают медленно'
      : 'Если shell запускается долго или сеть работает медленно, ';
  return `${head}
Токен сервера принят, локальная служба SSH запущена, но проверочная команда сервера осталась без ответа. ${slow}В разделе «Настройки → Подключение» можно увеличить время ожидания.`;
}

// The component host ended while the connection was wanted. `output` is what it and its components printed,
// `early` whether this was while the connection was being set up.
export function componentFailure(output, early) {
  const refused = /cc-desk-tunnel: cannot start (\S+) error (\d+)/.exec(output);
  if (refused) {
    const [, name, code] = refused;
    return blocked.has(code)
      ? `${name} был перехвачен Windows или программным обеспечением безопасности, и его не удалось запустить (системная ошибка ${code}).
${securityHint}`
      : `${name} Невозможно запустить (системная ошибка ${code}).
Пожалуйста, переустановите это приложение; если оно все еще появляется, проверьте запись перехвата защитного программного обеспечения.`;
  }
  const exited = /cc-desk-tunnel: (\S+) exited (\d+)/.exec(output);
  const name = exited?.[1] ?? '';
  const code = exited ? `(Код выхода ${exited[2]})` : '';
  // Otherwise the last line it printed is what is known of why.
  const said = lastLine(output);
  if (/^sshd/i.test(name))
    return `Встроенная служба OpenSSH(sshd.exe) завершила работу ${code}. ${
      said
        ? `
Вывод: ${said}`
        : '\nПожалуйста, переподключитесь; переустановите приложение, если оно появляется повторно.'
    }`;
  if (said)
    return `Локальная служба SSH ${early ? 'не запустилась' : 'завершила работу'}.
Вывод: ${said}`;
  // Ended at once without a word: that is what a program stopped by security software looks like.
  return early
    ? `Не удалось запустить локальную службу SSH.
Распространенная причина заключается в том, что встроенный PowerShell или OpenSSH перехватывается программным обеспечением безопасности. ${securityHint}`
    : 'Локальная служба SSH завершила работу.\nПожалуйста, переподключитесь.';
}
export const lastLine = (output) =>
  String(output ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('cc-desk-tunnel:'))
    .at(-1)
    ?.slice(0, 300) ?? '';

// The computer's OpenSSH is set to run commands in a shell the bundled one cannot be made to bring back to cmd.exe.
export function unsupportedShell(path) {
  return `Оболочкой по умолчанию этой машины OpenSSH является ${path}, и встроенный сервис SSH не может выполнять под ней команды.
Поддерживает cmd, PowerShell и Git Bash; DefaultShell и DefaultShellCommandOption можно удалить или изменить обратно в реестре HKLM\\SOFTWARE\\OpenSSH.`;
}

// A bundled program is not where it was installed, which is what a quarantine leaves behind.
export function missingComponent(name) {
  return `Не найден компонент ${name}, поставляемый с приложением.
Возможно, антивирус или Защитник Windows удалил его или поместил в карантин. ${securityHint}
Если записи о карантине нет, переустанови приложение.`;
}
