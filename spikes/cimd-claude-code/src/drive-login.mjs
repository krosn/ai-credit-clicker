// Drives `claude mcp login <name> --no-browser` and completes the browser leg with Playwright.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire('/opt/node22/lib/node_modules/');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('playwright')); }

const name = process.argv[2] ?? 'burner';
const child = spawn('script', ['-qfc', `claude mcp login ${name} --no-browser`, '/dev/null'], { stdio: ['pipe', 'pipe', 'pipe'] });
let out = '';
const urlP = new Promise((resolve) => child.stdout.on('data', (d) => {
  out += d.toString(); process.stdout.write(d.toString().replace(/\x1b\][^\x07]*\x07|\x1b\[[0-9;]*[A-Za-z]/g, ''));
  const m = /(https:\/\/localhost:4000\/auth\?[^\s\x07\x1b]+)/.exec(out); if (m) resolve(m[1]);
}));
const done = new Promise((r) => child.on('exit', (c) => r(c)));
const url = await urlP;
const redirectPort = new URL(new URL(url).searchParams.get('redirect_uri')).port;
console.log('\n[driver] Claude Code redirect port:', redirectPort);

const browser = await chromium.launch({ args: ['--ignore-certificate-errors'] });
const page = await browser.newPage();
let callbackUrl;
page.on('request', (r) => { if (r.url().includes('/callback')) callbackUrl = r.url(); });
await page.goto(url);
console.log('[driver] page:', page.url(), '|', (await page.textContent('body')).replace(/\s+/g, ' ').slice(0, 200));
await page.fill('input[name=login]', 'kevin');
await page.fill('input[name=password]', 'anything');
await page.click('button[type=submit]');
await page.waitForLoadState();
console.log('[driver] page:', page.url(), '|', (await page.textContent('body')).replace(/\s+/g, ' ').slice(0, 300));
if (!callbackUrl) { await page.click('button[type=submit]'); await page.waitForTimeout(2000); }
console.log('[driver] final:', page.url(), '| callback seen:', callbackUrl);
console.log('[driver] body:', (await page.textContent('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 300));
await browser.close();
const code = await Promise.race([done, new Promise((r) => setTimeout(() => r('timeout'), 10000))]);
console.log('[driver] claude exit:', code);
if (code === 'timeout') { child.kill(); }
process.exit(0);
