import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { Session } from '@cc-desk-tunnel/protocol';
import { folderName } from './paths.ts';
import { isMac } from './platform.ts';
import { Modal } from './ui.tsx';

// The dialogs share the window's busy flag and error line, so a failed request stays visible in the open dialog.
type DialogProps = { busy: boolean; connected: boolean; error: string | null; close: () => void };

export function AddProjectDialog({
  busy,
  connected,
  error,
  close,
  add,
  title = 'Добавить проект',
  action = 'добавить',
}: DialogProps & { add: (path: string) => void; title?: string; action?: string }) {
  const [path, setPath] = useState('');
  return (
    <Modal
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          add(path.trim());
        }}
      >
        <label>
          {'Собственный каталог проекта'}
          <input
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder={isMac ? '/Users/me/projects/my-project' : 'D:\\projects\\my-project'}
            maxLength={2048}
            required
            spellCheck={false}
          />
        </label>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>
            {'Отмена'}
          </button>
          <button className="button primary" disabled={busy || !connected}>
            <Plus />
            {action}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteSessionDialog({
  session,
  native,
  busy,
  connected,
  error,
  close,
  confirm,
}: DialogProps & {
  session: Session;
  native: boolean;
  confirm: () => void;
}) {
  return (
    <Modal
      title={'Удалить сессия'}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <p className="delete-question">
        {'Удалить "'}
        {session.title}”？
      </p>
      <p className="muted">
        {native
          ? 'Собственные записи сессии Claude Code и отображения агента будут удалены, а собственные файлы проекта останутся без изменений.'
          : 'Записи сессий удаляются, а файлы проекта остаются без изменений.'}
      </p>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={close}>
          {'Отмена'}
        </button>
        <button
          type="button"
          className="button danger"
          disabled={busy || !connected}
          onClick={confirm}
        >
          <Trash2 />
          {'Удалить'}
        </button>
      </div>
    </Modal>
  );
}

export function RenameSessionDialog({
  session,
  busy,
  connected,
  error,
  close,
  rename,
}: DialogProps & {
  session: Session;
  rename: (title: string) => void;
}) {
  const [title, setTitle] = useState(session.title);
  return (
    <Modal
      title={'Переименовать сессия'}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          rename(title);
        }}
      >
        <label>
          {'Название'}
          <input
            autoFocus
            maxLength={120}
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>
            {'Отмена'}
          </button>
          <button className="button primary" disabled={busy || !connected}>
            <Check />
            {'Сохранить'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function RenameProjectDialog({
  path,
  name: current,
  busy,
  connected,
  error,
  close,
  rename,
}: DialogProps & {
  path: string;
  name: string;
  rename: (name: string) => void;
}) {
  const [name, setName] = useState(current);
  return (
    <Modal
      title={'Отображаемое имя проекта'}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          rename(name.trim());
        }}
      >
        <label>
          {'отображаемое имя'}
          <input
            autoFocus
            maxLength={60}
            value={name}
            placeholder={folderName(path)}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <p className="muted">
          {'Меняйте только имя, а не папку '}
          <code>{path}</code>
          {'; Оставьте имя папки восстановления пустым.'}
        </p>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>
            {'Отмена'}
          </button>
          <button className="button primary" disabled={busy || !connected}>
            <Check />
            {'Сохранить'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
