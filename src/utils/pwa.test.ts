import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isIOSUserAgent,
  isUserActivelyEditing,
  shouldReloadOnControllerChange,
} from './pwa.ts';
import { postStockMovement } from './stockApi.ts';

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 8 bytes, then IHDR length (4) + type (4) + width (4) + height (4)
  assert.deepEqual(Array.from(buf.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('manifest.webmanifest and PNG icons meet PWA specifications with exact dimensions', () => {
  const manifestPath = path.resolve('public/manifest.webmanifest');
  assert.equal(fs.existsSync(manifestPath), true);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    name: string;
    short_name: string;
    start_url: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
  };

  assert.equal(manifest.name, 'Mupikou');
  assert.equal(manifest.short_name, 'Mupikou');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);

  const any192 = manifest.icons.find((i) => i.sizes === '192x192' && i.purpose === 'any');
  const any512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'any');
  const mask512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'maskable');
  assert.ok(any192, 'Missing 192x192 any icon');
  assert.ok(any512, 'Missing 512x512 any icon');
  assert.ok(mask512, 'Missing 512x512 maskable icon');
  assert.equal(any192!.type, 'image/png');
  assert.equal(any512!.type, 'image/png');
  assert.equal(mask512!.type, 'image/png');
  assert.notEqual(any512!.src, mask512!.src, 'Separate any and maskable icons required');

  assert.deepEqual(readPngDimensions(path.resolve(`public${any192!.src}`)), { width: 192, height: 192 });
  assert.deepEqual(readPngDimensions(path.resolve(`public${any512!.src}`)), { width: 512, height: 512 });
  assert.deepEqual(readPngDimensions(path.resolve(`public${mask512!.src}`)), { width: 512, height: 512 });
  assert.deepEqual(readPngDimensions(path.resolve('public/apple-touch-icon.png')), { width: 180, height: 180 });
});

test('index.html links manifest, theme-color, icons, and apple-touch-icon', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(html, /name="theme-color"\s+content="#/);
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
  assert.match(html, /href="\/pwa-192x192\.png"/);
  assert.match(html, /href="\/pwa-512x512\.png"/);
});

test('service worker strictly bypasses /api/*, caches offline.html, and does not auto-skipWaiting', () => {
  const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.equal(fs.existsSync(path.resolve('public/offline.html')), true);
  assert.match(sw, /pathname\.startsWith\('\/api\/'\)/);
  assert.match(sw, /request\.method !== 'GET'/);
  assert.match(sw, /OFFLINE_URL = '\/offline\.html'/);
  assert.match(sw, /event\.data\.type === 'SKIP_WAITING'/);
  // Ensure install listener does NOT unconditionally call self.skipWaiting()
  const installBlock = sw.match(/addEventListener\('install',[\s\S]*?\n\}\);/)?.[0] || '';
  const installCodeOnly = installBlock.replace(/\/\/.*$/gm, '');
  assert.ok(installCodeOnly.length > 0);
  assert.equal(/self\.skipWaiting\s*\(/.test(installCodeOnly), false);
});

test('vercel.json rewrite rule does NOT rewrite manifest, sw.js, offline.html, icons, or /api/*', () => {
  const vercel = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8')) as {
    rewrites: Array<{ source: string; destination: string }>;
  };
  assert.ok(vercel.rewrites.length > 0);
  const spaRule = vercel.rewrites[0];
  const regex = new RegExp(`^${spaRule.source}$`);

  // Must NOT be rewritten to index.html
  for (const excluded of [
    '/manifest.webmanifest',
    '/sw.js',
    '/offline.html',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/apple-touch-icon.png',
    '/icon.svg',
    '/api/stock',
    '/api/auth',
  ]) {
    assert.equal(regex.test(excluded), false, `vercel.json must NOT rewrite ${excluded}`);
  }

  // SPA routes MUST still rewrite to index.html
  for (const route of ['/', '/dashboard/stock', '/stock/entrees', '/authentication/default/jwt/login']) {
    assert.equal(regex.test(route), true, `vercel.json SHOULD rewrite SPA route ${route}`);
  }
});

test('PWA update guard prevents reload while typing or before explicit user request', () => {
  assert.equal(isUserActivelyEditing({ tagName: 'INPUT', type: 'text' } as unknown as Element), true);
  assert.equal(isUserActivelyEditing({ tagName: 'TEXTAREA' } as unknown as Element), true);
  assert.equal(isUserActivelyEditing({ tagName: 'SELECT' } as unknown as Element), true);
  assert.equal(isUserActivelyEditing({ tagName: 'DIV', isContentEditable: true } as unknown as Element), true);
  assert.equal(isUserActivelyEditing({ tagName: 'INPUT', type: 'checkbox' } as unknown as Element), false);
  assert.equal(isUserActivelyEditing({ tagName: 'INPUT', type: 'text', disabled: true } as unknown as Element), false);
  assert.equal(isUserActivelyEditing({ tagName: 'BUTTON' } as unknown as Element), false);
  assert.equal(isUserActivelyEditing(null), false);

  assert.equal(shouldReloadOnControllerChange({ userRequestedUpdate: false, activelyEditing: false }), false);
  assert.equal(shouldReloadOnControllerChange({ userRequestedUpdate: true, activelyEditing: true }), false);
  assert.equal(shouldReloadOnControllerChange({ userRequestedUpdate: true, activelyEditing: false }), true);

  assert.equal(isIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), true);
  assert.equal(isIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5), false);
});

test('stockApi refuses stock movements when offline instead of announcing success', async () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { onLine: false },
  });
  try {
    const res = await postStockMovement('fake-token', {
      reference: 'ART-001',
      type: 'entree',
      quantite: 5,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, 'OFFLINE');
      assert.match(res.error.message, /hors connexion/i);
      assert.match(res.error.message, /n'a pas été enregistrée/i);
    }
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'navigator', originalDescriptor);
    }
  }
});
