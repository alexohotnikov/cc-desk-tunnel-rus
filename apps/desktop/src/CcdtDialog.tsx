import { ExternalLink } from 'lucide-react';
import { CopyButton } from './copy.tsx';
import { project } from './project.tsx';
import { Modal } from './ui.tsx';

const script = `https://raw.githubusercontent.com/sun168567/cc-desk-tunnel/main/deploy/install-ccdt`;

// The one line that installs ccdt of `version`, the service's, on this system; see docs/cli.md.
export function installCommand(platform: string, version: string) {
  return platform === 'win32'
    ? `$env:CCDT_VERSION = '${version}'; irm ${script}.ps1 | iex`
    : `curl -fsSL ${script}.sh | CCDT_VERSION=${version} sh`;
}

// Opening a session in ccdt found it not installed, or `installed` of another release than the service's.
export function CcdtDialog({
  installed,
  version,
  close,
}: {
  installed?: string;
  version: string;
  close: () => void;
}) {
  const platform = window.desktop?.platform ?? '';
  const command = installCommand(platform, version);
  return (
    <Modal title={installed ? 'Обновление ccdt' : 'Установить ccdt'} onClose={close}>
      <div className="dialog-form ccdt-dialog">
        <p>
          {installed
            ? `ccdt на этом компьютере — ${installed}, и для подключения он должен совпадать с ${version} на сервере.`
            : 'Чтобы открыть с помощью ccdt, вам необходимо сначала установить терминальный клиент ccdt: используйте исходный Claude Code в своем терминале и поделитесь сеансом здесь.'}
        </p>
        <p className="muted">
          {'в'}
          {platform === 'win32' ? ' PowerShell ' : 'терминал'}
          {'Запустите в нем следующую строку, а затем после установки выберите «Открыть в ccdt»:'}
        </p>
        <div className="code-block">
          <pre>
            <code>{command}</code>
          </pre>
          <span className="code-actions">
            <CopyButton text={command} label={'команда копирования'} />
          </span>
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              void window.desktop?.openExternal(`${project.url}#Терминальный клиент-ccdt`)
            }
          >
            <ExternalLink />
            {'Инструкции по установке'}
          </button>
          <button type="button" className="button primary" onClick={close}>
            {'понял'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
