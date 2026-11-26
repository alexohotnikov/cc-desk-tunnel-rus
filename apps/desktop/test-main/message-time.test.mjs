import { test } from 'node:test';
import assert from 'node:assert/strict';
import { messageTime } from '../src/messageTime.ts';

test('message dates distinguish today, yesterday, older years and invalid timestamps', () => {
  const now = new Date(2026, 0, 1, 12);
  assert.match(messageTime(new Date(2026, 0, 1, 9).toISOString(), now).short, /^Сегодня 09:00$/);
  assert.match(messageTime(new Date(2025, 11, 31, 9).toISOString(), now).short, /^Вчера 09:00$/);
  assert.match(messageTime(new Date(2025, 11, 30, 9).toISOString(), now).short, /2025/);
  assert.match(messageTime(now.toISOString(), now).full, /2026.*12:00:00/);
  assert.equal(messageTime('invalid', now), null);
});
