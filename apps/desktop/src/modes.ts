import type { PermissionMode } from '@cc-desk-tunnel/protocol';

// The names of Claude Code's modes, as the mode menu shows them.
export const modeNames: Record<PermissionMode, string> = {
  auto: 'Автоматическое подтверждение',
  default: 'Ручное подтверждение',
  acceptEdits: 'Разрешать редактирование',
  plan: 'Планирование',
  bypassPermissions: 'Без проверки разрешений',
};
// The modes the shortcut goes through in turn. Asking about nothing is chosen only from the menu, after a warning.
const cycled: PermissionMode[] = ['auto', 'default', 'acceptEdits', 'plan'];
export const nextMode = (mode: PermissionMode) =>
  cycled[(cycled.indexOf(mode) + 1) % cycled.length];
