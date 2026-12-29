import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const candidates = [process.env.CHROME_BIN, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
  for (const c of candidates) {
    if (spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) return c;
  }
  throw new Error('Chrome or Chromium is required for the browser layout test');
}

test('browser at 360 px: controls have at least 8 px of horizontal padding and lyric staff letters are readable', { timeout: 45000 }, async () => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
    // The app reloads when its service worker first takes control of the page.
    if (url.pathname === '/sw.js') { res.writeHead(404); res.end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cantores-browser-'));
  let chrome;
  try {
    chrome = spawn(findChrome(), [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      '--remote-debugging-pipe', '--user-data-dir=' + profile, 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

    let nextId = 0;
    let buffer = '';
    const pending = new Map();
    chrome.stdio[4].on('data', (chunk) => {
      buffer += chunk.toString();
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const raw = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!raw) continue;
        const msg = JSON.parse(raw);
        if (msg.id && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
        }
      }
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const evaluate = async (expression) => {
      const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    await call('Page.enable');
    await call('Network.enable');
    await call('Network.setBypassServiceWorker', { bypass: true });

    let loads = 0;
    const load = async () => {
      await call('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/?load=' + (++loads) });
      for (let i = 0; i < 100; i++) {
        if (await evaluate("document.readyState === 'complete' && location.search === '?load=" + loads + "' && !!document.querySelector('#main')?.children.length")) {
          await evaluate('document.fonts.ready.then(() => true)');
          return;
        }
        await delay(50);
      }
      throw new Error('Cantores did not load');
    };

    for (const width of [360, 399, 400]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: true });
      for (const screen of ['hot_cross_buns_rh', 'bridge_o_sanctissima', 'amazing_grace_shared', 'hymn']) {
        const measure = async () => {
          await load();
          await evaluate('(' + function (name) {
            if (name === 'hymn') {
              document.querySelector('[data-hymn="alma-redemptoris"]').click();
              document.querySelector('[data-action="next"]').click();
            } else {
              document.querySelector('[data-foundation="' + name + '"]').click();
            }
          }.toString() + ')(' + JSON.stringify(screen) + ')');
          return await evaluate('(' + function () {
            const controls = [...document.querySelectorAll('.practice button, .practice summary, .practice select, .practice .shared-hands')]
              .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            const measured = controls.map((e) => {
              const css = getComputedStyle(e);
              let left = parseFloat(css.paddingLeft);
              let right = parseFloat(css.paddingRight);
              const box = e.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(e);
              const text = range.getBoundingClientRect();
              if (e.tagName !== 'SELECT' && text.width) {
                left = Math.min(left, text.left - box.left - parseFloat(css.borderLeftWidth));
                right = Math.min(right, box.right - text.right - parseFloat(css.borderRightWidth));
              }
              return { text: e.textContent.trim(), left, right };
            });
            const mode = getComputedStyle(document.querySelector('.controls [aria-label="Mode"]'));
            let minLetter = Infinity;
            let overlaps = 0;
            let lyricStaffs = 0;
            for (const svg of document.querySelectorAll('#staff svg.has-lyrics')) {
              lyricStaffs++;
              for (const name of svg.querySelectorAll('.name')) {
                minLetter = Math.min(minLetter, parseFloat(getComputedStyle(name).fontSize) * svg.getScreenCTM().a);
              }
              for (const step of svg.querySelectorAll('.step')) {
                const lyric = step.querySelector('.lyric');
                if (!lyric) continue;
                const a = lyric.getBoundingClientRect();
                for (const other of step.querySelectorAll('.name, .head')) {
                  const b = other.getBoundingClientRect();
                  if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps++;
                }
              }
            }
            return {
              measured, flexGrow: mode.flexGrow, flexShrink: mode.flexShrink,
              overflow: document.documentElement.scrollWidth > innerWidth,
              minLetter: Number.isFinite(minLetter) ? minLetter : null, overlaps, lyricStaffs,
            };
          }.toString() + ')()');
        };
        let result;
        try {
          result = await measure();
        } catch (err) {
          if (!/navigated or closed|Execution context was destroyed|Cannot find context/.test(err.message)) throw err;
          result = await measure();
        }
        const label = width + ' px, ' + screen;
        assert.ok(result.measured.length >= 3, label);
        for (const c of result.measured) {
          assert.ok(c.left >= 7.99 && c.right >= 7.99, label + ': "' + c.text + '" has padding ' + c.left.toFixed(1) + ' / ' + c.right.toFixed(1));
        }
        assert.equal(result.flexGrow, '0', label + ': Wait/Listen group grows');
        assert.equal(result.flexShrink, '0', label + ': Wait/Listen group shrinks');
        assert.equal(result.overflow, false, label + ': horizontal overflow');
        if (screen === 'hymn') {
          assert.ok(result.lyricStaffs > 0, label + ': no lyric staff');
          assert.ok(result.minLetter >= 12, label + ': lyric staff letters are ' + result.minLetter + ' px');
          assert.equal(result.overlaps, 0, label + ': lyrics overlap letters or notes');
        }
      }
    }
  } finally {
    if (chrome && chrome.exitCode === null) {
      const exited = new Promise((resolve) => chrome.once('exit', resolve));
      chrome.kill('SIGKILL');
      await exited;
    }
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // A leftover temporary profile must not fail the test.
    }
  }
});
