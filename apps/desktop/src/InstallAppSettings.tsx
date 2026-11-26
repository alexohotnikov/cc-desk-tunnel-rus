import { useState } from 'react';
import { webAppBadgeSchema, webAppNameSchema } from '@cc-desk-tunnel/protocol';
import { Page, Row, Switch } from './ui.tsx';

type Settings = { name: string; label: string; badge: boolean };
const defaultName = 'CC Desk Tunnel';
const storageKey = `web-app:${new URL('./', location.href).pathname}`;
function read(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {};
  } catch {}
  const query = new URLSearchParams(location.search);
  const storedName = webAppNameSchema.safeParse(saved.name).data;
  const one = (key: string) => {
    const values = query.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  };
  const label = webAppBadgeSchema.safeParse(storedName ? saved.label : one('appLabel')).data ?? '';
  return {
    name: storedName ?? webAppNameSchema.safeParse(one('appName')).data ?? defaultName,
    label,
    badge: storedName && typeof saved.badge === 'boolean' ? saved.badge : !!label,
  };
}
function apply(value: Settings) {
  const query = new URLSearchParams({ appName: value.name });
  if (value.badge && value.label) query.set('appLabel', value.label);
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifest) manifest.href = `./manifest.webmanifest?${query}`;
  document.title = value.name;
  let apple = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
  if (!apple) {
    apple = document.createElement('meta');
    apple.name = 'apple-mobile-web-app-title';
    document.head.append(apple);
  }
  apple.content = value.name;
  return query;
}
// Restore before login as installation is also available from the browser's own menu.
if (!window.desktop) apply(read());

const limitLabel = (value: string) =>
  Array.from(new Intl.Segmenter().segment(value), ({ segment }) => segment)
    .slice(0, 3)
    .join('');

export default function InstallAppSettings() {
  const [value, setValue] = useState(read);
  const [error, setError] = useState('');
  function change(fields: Partial<Settings>, composing = false) {
    const next = { ...value, ...fields };
    setValue(next);
    setError('');
    if (composing) return;
    const parsedName = webAppNameSchema.safeParse(next.name.trim() || defaultName);
    const parsedLabel = webAppBadgeSchema.safeParse(next.label);
    if (!parsedName.success)
      return setError(
        'Имена приложений должны иметь длину от 1 до 40 символов, за исключением управляющих символов.',
      );
    if (next.badge && next.label.trim() && !parsedLabel.success)
      return setError(
        'Содержание субтитров должно состоять из 1–3 символов, исключая управляющие символы.',
      );
    const settings = { ...next, name: parsedName.data, label: parsedLabel.data ?? '' };
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
      const url = new URL('./', location.href);
      url.search = apply(settings).toString();
      url.hash = location.hash === '#install' ? '' : location.hash;
      history.replaceState(history.state, '', url);
    } catch {
      setError(
        'Не удалось сохранить данные. Проверьте, поддерживает ли ваш браузер локальное хранилище.',
      );
    }
  }
  return (
    <Page
      title={'Приложение для телефона'}
      intro={'В меню браузера выберите «Добавить в телефон» или «Добавить на главный экран».'}
    >
      <div className="card">
        <Row title={'Имя приложения'}>
          <input
            className="setting-name"
            aria-label={'Имя приложения'}
            maxLength={40}
            placeholder={defaultName}
            value={value.name}
            onChange={(event) =>
              change({ name: event.target.value }, (event.nativeEvent as InputEvent).isComposing)
            }
            onCompositionEnd={(event) => change({ name: event.currentTarget.value })}
          />
        </Row>
        <Row title={'В правом верхнем углу значка отображается угловой знак.'}>
          <Switch
            label={'В правом верхнем углу значка отображается угловой знак.'}
            checked={value.badge}
            onChange={(badge) => change({ badge })}
          />
        </Row>
        {value.badge && (
          <Row title={'Содержание субтитров'}>
            <input
              className="setting-name"
              aria-label={'Содержание субтитров'}
              placeholder={'Максимум 3 символа'}
              value={value.label}
              onChange={(event) => {
                const composing = (event.nativeEvent as InputEvent).isComposing;
                change(
                  { label: composing ? event.target.value : limitLabel(event.target.value) },
                  composing,
                );
              }}
              onCompositionEnd={(event) => change({ label: limitLabel(event.currentTarget.value) })}
            />
          </Row>
        )}
      </div>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </Page>
  );
}
