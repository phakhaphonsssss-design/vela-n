import assert from 'node:assert/strict';
import test from 'node:test';
import { readLaunchAction } from './launchAction';

test('reads each action and removes it from the address', () => {
  for (const action of ['mood', 'task', 'habit', 'photo', 'share-failed']) {
    assert.deepEqual(readLaunchAction(`https://vela.test/?action=${action}`), { action, cleanUrl: '/' });
  }
});

test('keeps other parameters and the hash', () => {
  assert.deepEqual(readLaunchAction('https://vela.test/?demo=1&action=mood#top'), { action: 'mood', cleanUrl: '/?demo=1#top' });
});

test('an unknown or missing action opens nothing', () => {
  assert.deepEqual(readLaunchAction('https://vela.test/?action=wipe'), { action: null, cleanUrl: '/' });
  assert.deepEqual(readLaunchAction('https://vela.test/?demo=1'), { action: null, cleanUrl: '/?demo=1' });
});
