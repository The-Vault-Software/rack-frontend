#!/usr/bin/env node
/**
 * Phone audit: logs in, walks every section of the app at phone widths and
 * fails when something scrolls sideways or a section cannot be reached from
 * the phone menu. Accessibility problems (axe-core, WCAG 2.1 A/AA) are
 * reported; with --strict-a11y the serious and critical ones fail too.
 *
 *   AUDIT_EMAIL=... AUDIT_PASSWORD=... npm run audit:mobile
 *
 * Env: AUDIT_BASE_URL (default http://localhost:5173), AUDIT_EMAIL,
 * AUDIT_PASSWORD, AUDIT_SCREENSHOTS (a directory: saves one per page).
 * Needs a Chromium for Playwright (`npx playwright install chromium`).
 * Only reads: it opens pages and tabs, it never saves anything.
 */
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = (process.env.AUDIT_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const EMAIL = process.env.AUDIT_EMAIL;
const PASSWORD = process.env.AUDIT_PASSWORD;
const SHOTS = process.env.AUDIT_SCREENSHOTS;
const STRICT_A11Y = process.argv.includes('--strict-a11y');

if (!EMAIL || !PASSWORD) {
  console.error('Faltan AUDIT_EMAIL y AUDIT_PASSWORD (una cuenta con datos de prueba).');
  process.exit(2);
}

/** Sections of the app; tabs inside each page are found and opened on their own. */
const ROUTES = [
  '/dashboard', '/sales', '/accounts', '/inventory', '/contacts',
  '/analytics', '/adjustments', '/adjustments/new', '/settings',
];
/** Every non-admin section must be reachable from the bar or the "Más" sheet. */
const MENU_SECTIONS = [
  '/dashboard', '/sales', '/accounts', '/inventory', '/contacts',
  '/analytics', '/adjustments', '/settings',
];
const VIEWPORTS = [
  { name: '360', viewport: { width: 360, height: 740 } },
  { name: '390', viewport: { width: 390, height: 844 } },
];

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
// The TanStack devtools button (dev builds only) floats over the page.
const HIDE_DEVTOOLS = '.tsqd-parent-container{display:none!important}';

const failures = [];
const a11y = new Map(); // rule id -> { impact, help, pages:Set }

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
}

/**
 * Elements that stick out past the right edge of the screen, skipping those
 * an ancestor clips (overflow hidden/auto inside the screen), and listing
 * only the outermost of a nested group.
 */
async function overflowReport(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const pageScroll = document.scrollingElement.scrollWidth - vw;
    const clipped = (el) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const ox = getComputedStyle(a).overflowX;
        if (ox !== 'visible' && a.getBoundingClientRect().right <= vw + 1) return true;
      }
      return false;
    };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.right <= vw + 1 || clipped(el)) continue;
      if (out.some((o) => o.el.contains(el))) continue;
      out.push({ el, right: Math.round(r.right) });
    }
    const describe = (el) => {
      const cls = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 4).join('.') : '';
      const text = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return `<${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}> "${text}"`;
    };
    return {
      pageScroll: Math.max(0, pageScroll),
      offenders: out.slice(0, 5).map((o) => `${describe(o.el)} hasta ${o.right}px`),
    };
  });
}

async function runAxe(page, where) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE });
  const violations = await page.evaluate(async () =>
    (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations
      .map((v) => ({ id: v.id, impact: v.impact, help: v.help, html: v.nodes.map((n) => n.html.replace(/\s+/g, ' ').slice(0, 110)) })));
  for (const v of violations) {
    const entry = a11y.get(v.id) ?? { impact: v.impact, help: v.help, pages: new Set(), samples: new Set() };
    entry.pages.add(where);
    for (const h of v.html) if (entry.samples.size < 6) entry.samples.add(h);
    a11y.set(v.id, entry);
  }
}

async function checkView(page, where, label) {
  const { pageScroll, offenders } = await overflowReport(page);
  const ok = pageScroll === 0 && offenders.length === 0;
  console.log(`  ${ok ? '✓' : '✗'} ${where}${pageScroll ? ` · la página se desplaza ${pageScroll}px de lado` : ''}`);
  for (const o of offenders) console.log(`      ${o}`);
  if (!ok) failures.push(`[${label}] ${where}: se sale de la pantalla`);
  await runAxe(page, where);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${label}${where.replace(/[^\w]+/g, '_')}.png`) });
}

/** Tab rows inside the page: navs whose items are all buttons. */
async function tabButtons(page) {
  return page.locator('main nav').evaluateAll((navs) =>
    navs.flatMap((nav, n) => {
      const buttons = [...nav.children].flatMap((c) => (c.tagName === 'BUTTON' ? [c] : [...c.querySelectorAll(':scope > button')]));
      if (buttons.length < 2 || buttons.length !== nav.querySelectorAll('a, button').length) return [];
      return buttons.map((b, i) => ({ nav: n, index: i, text: b.innerText.trim().replace(/\s+/g, ' ') }));
    }));
}

async function login(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill('input[type=email]', EMAIL);
  await page.fill('input[type=password]', PASSWORD);
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return page;
}

async function auditMenu(page, label) {
  await page.goto(`${BASE}/sales`);
  await settle(page);
  const bar = page.getByRole('navigation', { name: 'Navegación principal' });
  const inBar = await bar.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  await bar.getByRole('button', { name: 'Más' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByText('Más opciones').waitFor();
  const inSheet = await sheet.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  const missing = MENU_SECTIONS.filter((href) => !inBar.includes(href) && !inSheet.includes(href));
  const logout = await sheet.getByRole('button', { name: /Cerrar sesión/ }).isVisible();
  await page.waitForTimeout(300);
  await runAxe(page, 'menú Más');
  const ok = missing.length === 0 && logout;
  console.log(`  ${ok ? '✓' : '✗'} menú: barra ${inBar.length} + hoja ${inSheet.length} secciones${logout ? ', cerrar sesión visible' : ', SIN cerrar sesión'}`);
  if (missing.length) failures.push(`[${label}] el menú no llega a: ${missing.join(', ')}`);
  if (!logout) failures.push(`[${label}] el menú no muestra "Cerrar sesión"`);

  // Every link in the sheet must navigate and close it.
  for (const href of inSheet) {
    await page.goto(`${BASE}/sales`);
    await settle(page);
    await bar.getByRole('button', { name: 'Más' }).click({ timeout: 5000 }).catch(() => {});
    if (!(await sheet.getByText('Más opciones').isVisible())) {
      failures.push(`[${label}] el botón "Más" no abre la hoja (probando ${href})`);
      continue;
    }
    await page.waitForTimeout(300);
    await sheet.locator(`a[href="${href}"]`).click();
    await page.waitForURL((u) => u.pathname === href, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    const arrived = new URL(page.url()).pathname === href;
    const closed = (await page.getByRole('dialog').count()) === 0;
    if (!arrived || !closed) failures.push(`[${label}] el enlace ${href} de la hoja ${arrived ? 'no la cierra' : 'no navega'}`);
  }
}

const browser = await chromium.launch();
try {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  for (const { name, viewport } of VIEWPORTS) {
    console.log(`\n${name}px`);
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    await context.addInitScript((css) => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style'); s.textContent = css; document.head.append(s);
      });
    }, HIDE_DEVTOOLS);
    const page = await login(context);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const route of ROUTES) {
      await page.goto(BASE + route);
      await settle(page);
      if (new URL(page.url()).pathname !== route) {
        failures.push(`[${name}] ${route} redirige a ${new URL(page.url()).pathname}`);
        continue;
      }
      const tabs = await tabButtons(page);
      if (tabs.length === 0) { await checkView(page, route, name); continue; }
      for (const tab of tabs) {
        // A "tab" that is really a link to another page leaves the route.
        if (new URL(page.url()).pathname !== route) { await page.goto(BASE + route); await settle(page); }
        await page.locator('main nav').nth(tab.nav).locator('button').nth(tab.index).click();
        await settle(page);
        await checkView(page, `${route} › ${tab.text}`, name);
      }
    }
    await auditMenu(page, name);
    for (const e of errors) failures.push(`[${name}] error de JavaScript: ${e}`);
    await context.close();
  }
} finally {
  await browser.close();
}

const serious = [...a11y].filter(([, v]) => v.impact === 'serious' || v.impact === 'critical');
console.log(`\nAccesibilidad (axe, WCAG 2.1 AA): ${a11y.size ? `${a11y.size} reglas incumplidas` : 'sin problemas'}`);
for (const [id, v] of a11y) {
  const pages = [...v.pages];
  console.log(`  ${v.impact.padEnd(8)} ${id}: ${v.help} · ${pages.length} vista(s), p. ej. ${pages.slice(0, 3).join(', ')}`);
  for (const h of v.samples) console.log(`             ${h}`);
}
if (STRICT_A11Y) for (const [id] of serious) failures.push(`accesibilidad: ${id}`);

if (failures.length) {
  console.log(`\n✗ ${failures.length} fallo(s):`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('\n✓ Nada se sale de la pantalla y todo el menú es alcanzable.');
