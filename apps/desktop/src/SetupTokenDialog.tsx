import type { SetupTokenResult } from '@cc-desk-tunnel/protocol';
import { CopyButton } from './copy.tsx';
import { Modal } from './ui.tsx';

export function SetupTokenDialog({
  result,
  close,
}: {
  result: SetupTokenResult;
  close: () => void;
}) {
  return (
    <Modal title={'Токен установки создан.'} onClose={close}>
      <div className="dialog-form">
        <p>
          {result.saved
            ? 'Сохраняется на сервере и используется для входа.'
            : 'Токен был сгенерирован, но не сохранен на сервере.'}
        </p>
        {result.error && (
          <p className="error-text" role="alert">
            {result.error}
          </p>
        )}
        <p className="muted">
          {
            'Это отображается только один раз, скопируйте и сохраните при необходимости; клиент не сохранит этот токен после закрытия.'
          }
        </p>
        <textarea
          className="setup-token-value"
          aria-label={'Сгенерированный токен установки'}
          value={result.token}
          readOnly
          rows={4}
          spellCheck={false}
        />
        <div className="dialog-actions">
          <CopyButton text={result.token} label={'копировать токен'} />
          <button type="button" className="button primary" onClick={close}>
            {'Закрыть'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
