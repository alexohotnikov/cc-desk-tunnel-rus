import assert from 'node:assert/strict';
import { test } from 'node:test';
import { upgradeText } from '../src/client-upgrade.ts';

test('each step of a client upgrade reads as one line, and a wait long enough to look like a hang says how long', () => {
  const service = { source: 'service' };
  const github = { source: 'github' };
  assert.equal(upgradeText({ ...service, phase: 'connecting' }), 'Подключение к серверу…');
  assert.equal(
    upgradeText({ ...github, phase: 'connecting' }, 12),
    'Подключение к GitHub, ожидание 12 сек.',
  );
  const half = { ...github, phase: 'downloading', received: 50, size: 100 };
  assert.equal(upgradeText(half, 2), 'Загрузка с GitHub 50%');
  assert.equal(upgradeText(half, 8), 'Загрузка с GitHub 50%, нет новых данных 8 сек.');
  assert.equal(
    upgradeText({ ...half, phase: 'retrying', attempt: 2, attempts: 5 }),
    'Соединение прервано, повторное подключение (попытка 2/5)',
  );
  assert.equal(
    upgradeText({ ...half, phase: 'retrying', attempt: 0 }),
    'Соединение прервано, загрузка возобновляется…',
  );
  assert.equal(
    upgradeText({ ...service, phase: 'installing' }),
    'Установка. После завершения клиент откроется автоматически',
  );
});
