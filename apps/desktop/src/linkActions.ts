import type { Link } from './links.ts';
import type { MenuItem } from './ui.tsx';

// What a click on a link does, and what its menu offers. `tell` shows a short message to the user.
type Tell = (text: string) => void;

export async function followLink(link: Link, tell: Tell) {
  try {
    if (link.kind === 'web') {
      if (window.desktop) await window.desktop.openLink(link.url);
      else window.open(link.url, '_blank', 'noopener,noreferrer');
    } else if (link.kind === 'elsewhere')
      tell(`Щелкните правой кнопкой мыши ${link.reason}, чтобы скопировать путь.`);
    else {
      const { line, column } = link;
      const said = await window.desktop!.actOnPath('open', link.path, { line, column });
      if (said) tell(said);
    }
  } catch {
    tell('Не удалось открыть эту ссылку.');
  }
}

export async function linkMenu(
  link: Link,
  tell: Tell,
  copy: (text: string) => void,
): Promise<{ heading?: string; items: MenuItem[] }> {
  if (link.kind === 'web')
    return {
      items: [
        { label: 'открыть ссылку', run: () => void followLink(link, tell) },
        { label: 'Копировать ссылку', run: () => copy(link.url) },
      ],
    };
  const copyPath: MenuItem = { label: 'копировать путь', run: () => copy(link.path) };
  if (link.kind === 'elsewhere') return { heading: link.reason, items: [copyPath] };
  const desktop = window.desktop!;
  const info = await desktop.inspectPath(link.path);
  const act = (action: Parameters<typeof desktop.actOnPath>[0], editor?: string) => () =>
    void desktop
      .actOnPath(action, link.path, { line: link.line, column: link.column, editor })
      .then(
        (said) => said && tell(said),
        () => tell('Операция не удалась, попробуйте еще раз.'),
      );
  const reveal: MenuItem = { label: 'показать в папке', run: act('reveal') };
  if (info.kind === 'missing')
    return { heading: 'Эта машина не может найти этот путь', items: [copyPath] };
  if (info.kind === 'directory')
    return {
      heading: info.runs ? 'Он запустит программу, не открывая ее напрямую.' : undefined,
      items: [
        ...(info.runs ? [] : [{ label: 'открыть папку', run: act('open') }]),
        reveal,
        copyPath,
      ],
    };
  const at = link.line ? `(строка ${link.line})` : '';
  // "打开" goes to the editor when there is a line to go to, so the default application is then a choice of its own.
  const items: MenuItem[] = [
    ...(info.runs ? [] : [{ label: 'Открыть', run: act('open') }]),
    ...info.editors.map((editor) => ({
      label: `Откройте ${at} с помощью ${editor.name}.`,
      run: act('editor', editor.scheme),
    })),
    ...(!info.runs && link.line && info.editors.length
      ? [{ label: 'Открыть с помощью приложения по умолчанию', run: act('default') }]
      : []),
    ...(!info.runs && info.openWith ? [{ label: 'Открыть с…', run: act('with') }] : []),
  ];
  return {
    heading: info.runs ? 'Он запустит программу, не открывая ее напрямую.' : undefined,
    items: [
      ...items,
      { ...reveal, separated: items.length > 0 },
      copyPath,
      { label: 'Копировать контент', run: act('content') },
      { label: 'Сохранить как…', run: act('save') },
    ],
  };
}
