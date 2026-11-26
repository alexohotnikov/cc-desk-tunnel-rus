import { useState } from 'react';
import { setPrefs, usePrefs } from './prefs.ts';
import { actions, comboOf, keyFor, show, usable } from './shortcuts.ts';
import type { Action } from './shortcuts.ts';
import { Page, Switch } from './ui.tsx';

export default function ShortcutSettings() {
  const prefs = usePrefs();
  const { enabled } = prefs.shortcuts;
  // The action whose next key press becomes its shortcut.
  const [recording, setRecording] = useState<Action | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const set = (action: Action, combo: string) =>
    setPrefs((value) => ({
      ...value,
      shortcuts: { ...value.shortcuts, keys: { ...value.shortcuts.keys, [action]: combo } },
    }));
  const stop = () => {
    setRecording(null);
    setFailure(null);
  };
  const listed = actions.filter((action) => !action.desktop || window.desktop);
  return (
    <Page
      title={'Горячие клавиши'}
      intro={
        'Сочетания клавиш работают только тогда, когда это окно находится на переднем плане, и не регистрируют глобальные горячие клавиши в системе; при открытии диалогового окна ключи передаются ему как есть.'
      }
    >
      <div className="card">
        <div className="setting-row">
          <span>
            <strong>{'Включить сочетания клавиш'}</strong>
            <small>
              {
                'После закрытия все следующие комбинации клавиш перестанут реагировать, а функции в меню по-прежнему будут доступны.'
              }
            </small>
          </span>
          <Switch
            label={'Включить сочетания клавиш'}
            checked={enabled}
            onChange={(value) => {
              stop();
              setPrefs((current) => ({
                ...current,
                shortcuts: { ...current.shortcuts, enabled: value },
              }));
            }}
          />
        </div>
      </div>
      <h2 className="page-heading">{'Комбинация клавиш'}</h2>
      <p className="muted">
        {
          'После щелчка по элементу нажмите новую комбинацию клавиш (должна включать Ctrl, Alt или Command или функциональную клавишу); нажмите Esc для отмены и нажмите Backspace, чтобы удалить сочетание клавиш для этого элемента.'
        }
      </p>
      {failure && (
        <p className="error-text" role="alert">
          {failure}
        </p>
      )}
      <div className="card">
        {listed.map(({ id, name }) => {
          const combo = keyFor(prefs, id);
          return (
            <div className="setting-row" key={id}>
              <span>
                <strong>{name}</strong>
              </span>
              <button
                type="button"
                className={`key-button ${recording === id ? 'recording' : ''}`}
                aria-label={`Изменить сочетание клавиш: ${name}.`}
                disabled={!enabled}
                onClick={() => {
                  setFailure(null);
                  setRecording(recording === id ? null : id);
                }}
                onBlur={() => recording === id && stop()}
                onKeyDown={(event) => {
                  if (recording !== id || event.key === 'Tab') return;
                  // The press is this box's alone: it must not run the shortcut it may already be.
                  event.preventDefault();
                  if (event.key === 'Escape') return stop();
                  if (event.key === 'Backspace' || event.key === 'Delete') {
                    set(id, '');
                    return stop();
                  }
                  const pressed = comboOf(event);
                  if (!pressed) return;
                  if (!usable(pressed))
                    return setFailure(
                      `${show(pressed)} предотвратит нормальный ввод; пожалуйста, добавьте Ctrl, Alt или Command.`,
                    );
                  const taken = listed.find(
                    (other) => other.id !== id && keyFor(prefs, other.id) === pressed,
                  );
                  if (taken)
                    return setFailure(`${show(pressed)} уже используется «${taken.name}».`);
                  set(id, pressed);
                  stop();
                }}
              >
                {recording === id
                  ? 'Нажмите новую комбинацию клавиш…'
                  : combo
                    ? show(combo)
                    : 'не установлено'}
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="button"
        onClick={() => {
          stop();
          setPrefs((value) => ({ ...value, shortcuts: { ...value.shortcuts, keys: {} } }));
        }}
      >
        {'Восстановить комбинацию клавиш по умолчанию'}
      </button>
    </Page>
  );
}
