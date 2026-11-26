import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markdown } from '../src/exportSession.ts';

test('Russian Markdown export preserves executable content, HTML details and line breaks', () => {
  const session = { id: 'session', title: 'Проверка', projectPath: '/tmp/проект' };
  const payloads = [
    { type: 'message.user', messageId: 'question', text: 'Проверь файл', scenario: 'chat' },
    {
      type: 'tool.requested',
      toolId: 'read',
      name: 'Read',
      input: '{"file_path":"/tmp/проект/app.py"}',
      target: 'Linux',
    },
    {
      type: 'tool.result',
      toolId: 'read',
      status: 'completed',
      output: 'print("你好")\n```',
      exitCode: 0,
    },
    { type: 'run.status', status: 'completed', connectionId: 'connection' },
  ];
  const events = payloads.map((payload, sequence) => ({
    sessionId: session.id,
    runId: 'run',
    sequence: sequence + 1,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, sequence)).toISOString(),
    payload,
  }));
  const text = markdown(session, events);
  assert.match(text, /- Проект: `\/tmp\/проект`\n- Время экспорта:/);
  assert.match(text, /<details>\n<summary>Инструмент Read · Завершено<\/summary>/);
  assert.match(text, /\n<\/details>/);
  assert.ok(text.includes('{"file_path":"/tmp/проект/app.py"}'));
  assert.ok(text.includes('````\nprint("你好")\n```\n````'));
  assert.doesNotMatch(text, /<подробности>|__CCDT_EXPR_/);
});
