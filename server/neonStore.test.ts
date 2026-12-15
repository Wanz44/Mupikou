import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHealthStatus,
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  sanitizeWorkspaceId,
  validateSyncInput,
} from './neonStore.ts';

test('sanitizeWorkspaceId enforces safe identifier format', () => {
  assert.equal(sanitizeWorkspaceId('mupikou-prod_1'), 'mupikou-prod_1');
  assert.equal(sanitizeWorkspaceId('bad id with spaces!'), 'mupikou-main');
  assert.equal(sanitizeWorkspaceId(undefined), 'mupikou-main');
});

test('validateSyncInput rejects invalid bodies and accepts valid snapshot payloads', () => {
  assert.equal(validateSyncInput(null).ok, false);
  assert.equal(validateSyncInput({ snapshot: { products: 'not-an-array' } }).ok, false);

  const valid = validateSyncInput({
    workspaceId: 'wanz-main',
    baseVersion: 3,
    snapshot: { products: [{ id: '1', stock: 12 }], orders: [] },
    pendingOperations: [
      { id: 'op-1', entity: 'products', action: 'adjust_stock', summary: '1 (+5)', timestamp: '2026-12-13T12:00:00Z' },
    ],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.workspaceId, 'wanz-main');
    assert.equal(valid.data.baseVersion, 3);
    assert.equal(valid.data.pendingOperations?.length, 1);
  }
});

test('server Neon store gracefully reports local-only when DATABASE_URL is unset', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const health = await getHealthStatus();
    assert.equal(health.ok, true);
    assert.equal(health.databaseConfigured, false);
    assert.equal(health.provider, 'local-storage');

    const pulled = await pullWorkspaceSnapshot('mupikou-main');
    assert.equal(pulled.ok, true);
    assert.equal(pulled.configured, false);
    assert.equal(pulled.mode, 'local-only');

    const pushed = await pushWorkspaceSnapshot({
      workspaceId: 'mupikou-main',
      baseVersion: 1,
      snapshot: { products: [] },
      pendingOperations: [],
    });
    assert.equal(pushed.ok, true);
    assert.equal(pushed.configured, false);
    assert.equal(pushed.mode, 'local-only');
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});
