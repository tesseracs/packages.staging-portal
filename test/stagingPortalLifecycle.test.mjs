import assert from 'node:assert/strict';
import test from 'node:test';

import {
  millisecondsUntilProjectAccessRefresh,
  resolvePreparedProjectAccess,
  stagingPortalProjectActions,
  validateRememberedStagingAccess,
} from '../dist/stagingPortalLifecycle.js';

const project = {
  id: 'mobile',
  version: '1.0.0',
  build: 'abc123',
  href: 'exps://staging.example.test/expo',
  qrData: 'exps://staging.example.test/expo',
  variant: 'qr',
};

test('validates remembered browser access asynchronously', async () => {
  let calls = 0;
  const result = await validateRememberedStagingAccess(true, async () => {
    calls += 1;
    return true;
  });

  assert.equal(result, 'granted');
  assert.equal(calls, 1);
});

test('treats rejected remembered access as a generic validation failure', async () => {
  const result = await validateRememberedStagingAccess(true, async () => {
    throw new Error('raw upstream authentication error');
  });

  assert.equal(result, 'failed');
});

test('returns expired when the server no longer accepts remembered access', async () => {
  const result = await validateRememberedStagingAccess(true, async () => false);

  assert.equal(result, 'expired');
});

test('preserves legacy remembered access when no validator is configured', async () => {
  assert.equal(await validateRememberedStagingAccess(true), 'granted');
  assert.equal(await validateRememberedStagingAccess(false), 'expired');
});

test('prepares a fresh href without mutating the configured project', async () => {
  const prepared = await resolvePreparedProjectAccess(project, async (requestedProject) => ({
    href: `${requestedProject.href}?launch=fresh`,
    expiresAt: 2_000_000_000_000,
  }));

  assert.equal(prepared.href, 'exps://staging.example.test/expo?launch=fresh');
  assert.equal(prepared.expiresAt, 2_000_000_000_000);
  assert.equal(project.href, 'exps://staging.example.test/expo');
});

test('never forwards dynamic QR data to the external QR renderer', async () => {
  const prepared = await resolvePreparedProjectAccess(project, async () => ({
    href: 'exps://staging.example.test/expo?launch=secret',
    qrData: 'secret-native-token',
  }));

  assert.equal('qrData' in prepared, false);
});

test('preserves static project access when no preparer is configured', async () => {
  const prepared = await resolvePreparedProjectAccess(project);

  assert.equal(prepared.href, project.href);
  assert.equal(prepared.expiresAt, undefined);
});

test('passes the selected project action into access preparation', async () => {
  const action = { label: 'Open simulator', href: 'https://simulator.example.test' };
  let selectedAction;

  const prepared = await resolvePreparedProjectAccess(
    { ...project, actions: [action] },
    async (_requestedProject, requestedAction) => {
      selectedAction = requestedAction;
      return { href: `${requestedAction.href}?launch=fresh` };
    },
    action,
  );

  assert.equal(selectedAction, action);
  assert.equal(prepared.href, 'https://simulator.example.test?launch=fresh');
});

test('opens the selected static action when no preparer is configured', async () => {
  const action = { label: 'Open simulator', href: 'https://simulator.example.test' };
  const prepared = await resolvePreparedProjectAccess(project, undefined, action);

  assert.equal(prepared.href, action.href);
});

test('keeps installer downloads separate from runnable project actions', () => {
  const download = {
    id: 'windows',
    label: 'Windows',
    href: '/MemuliInstaller.exe',
    version: '1.0.0',
    build: 'abc123',
    available: true,
  };
  const actions = stagingPortalProjectActions(
    { ...project, downloads: [download] },
    'Open mobile',
  );

  assert.deepEqual(actions, [{ label: 'Open mobile', href: project.href }]);
  assert.equal(actions.includes(download), false);
});

test('rejects unusable prepared access before navigation or QR rendering', async () => {
  await assert.rejects(
    resolvePreparedProjectAccess(project, async () => ({ href: '  ' })),
    /usable href/,
  );
});

test('lets a project preparer report that browser access expired', async () => {
  assert.equal(await resolvePreparedProjectAccess(project, async () => null), null);
});

test('refreshes prepared access before expiry with a safe minimum delay', () => {
  assert.equal(millisecondsUntilProjectAccessRefresh(100_000, 60_000), 25_000);
  assert.equal(millisecondsUntilProjectAccessRefresh(60_100, 60_000), 1_000);
});
