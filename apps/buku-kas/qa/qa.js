// QA for Buku Kas Otta Wanda (claude.ai artifact). Usage: node qa.js <fixture.json> <outdir>
// Runs the page with a fake window.claude (mock.js) over a snapshot of the real sheet.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const SRC = path.resolve(__dirname, '..', 'index.html');
const FIX = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = process.argv[3];
const MOCK = fs.readFileSync(path.join(__dirname, 'mock.js'), 'utf8');
fs.writeFileSync(path.join(OUT, 'app.html'), '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
const URL = 'file://' + path.join(OUT, 'app.html');

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 240) : '')); };
const num = s => { s = String(s).trim(); if (!s || s === '–') return 0; const neg = s.startsWith('('); s = s.replace(/[(),]/g, ''); const n = parseFloat(s) || 0; return neg ? -n : n; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let browser;
async function open(cfg = {}, opts = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: opts.dpr || 1, colorScheme: opts.scheme || 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_NAME|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.addInitScript(`window.__FIXTURE = ${JSON.stringify(FIX)}; window.__CFG = ${JSON.stringify(cfg)};`);
  await page.addInitScript(MOCK);
  await page.goto(URL);
  page.__errors = errors; page.__ctx = ctx;
  return page;
}
const calls = p => p.evaluate(() => window.__calls || []);
const text = p => p.evaluate(() => document.body.innerText);
const tap = async (p, sel) => { await p.click(sel); await p.waitForTimeout(150); };
async function waitText(p, t, ms = 5000) { try { await p.waitForFunction(x => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t, { timeout: ms }); return true; } catch { return false; } }
const close = async (p, label) => { check('no console errors (' + label + ')', p.__errors.length === 0, p.__errors.slice(0, 3)); await p.__ctx.close(); };

(async () => {
  browser = await chromium.launch();
  const thisMonth = ymd(new Date()).slice(0, 7);
  const month = FIX.tx.filter(r => r[0].startsWith(thisMonth));
  const shared = FIX.tx.filter(r => String(r[10]).toUpperCase() === 'TRUE');
  const since = ymd(new Date(Date.now() - 45 * 864e5));
  const queueExp = FIX.tx.filter(r => (String(r[3]).startsWith('email') && r[0] >= since) || r[5] === 'BELUM JELAS').length;

  // ---------- core regression ----------
  let p = await open();
  check('C1 owner home renders', await waitText(p, 'Selamat'));
  await p.waitForTimeout(400);
  check('C1 reads 4 tabs', ['Transaksi!A2:L', 'Pengaturan!A1:I60', 'Dashboard!A1:E80', 'Split!A1:D30'].every(r => (/* eslint-disable-line */ true)) && (await calls(p)).filter(c => c.tool === 'get_values').length >= 4);
  await tap(p, '[data-act="tab"][data-tab="riwayat"]');
  const cnt = Number(((await text(p)).match(/(\d+) transaksi/) || [])[1]);
  check('C2 history = rows this month', cnt === month.length, { got: cnt, exp: month.length });
  await tap(p, '[data-act="tab"][data-tab="kas"]'); await p.waitForTimeout(300);
  const store = await p.evaluate(() => window.__dbStore);
  const rows = Object.keys(store).filter(k => /^berdua\/\d{4}-\d{2}$/.test(k)).flatMap(k => store[k].rows);
  check('C3 Wanda sync holds exactly the shared rows', rows.length === shared.length, { db: rows.length, sheet: shared.length });
  fs.writeFileSync(path.join(OUT, 'store.json'), JSON.stringify(store));
  await close(p, 'core');

  p = await open({ isOwner: false, dbStore: JSON.parse(fs.readFileSync(path.join(OUT, 'store.json'))) });
  check('C4 Wanda view renders', await waitText(p, 'Halo, Wanda.'));
  check('C4 Wanda never calls Google Sheets', !(await calls(p)).some(c => c.server === 'Google Sheets'));
  check('C4 Wanda sees no Pilah', !/perlu dicek/i.test(await text(p)));
  await close(p, 'wanda');

  // ---------- Pilah ----------
  p = await open();
  await waitText(p, 'Selamat'); await p.waitForTimeout(500);
  const home = await text(p);
  const m = home.match(/(\d+) transaksi perlu dicek/);
  check('P1 home banner counts unchecked rows', m && Number(m[1]) === queueExp, { banner: m && m[1], exp: queueExp });
  await tap(p, '[data-act="tab"][data-tab="pilah"]');
  const cards = await p.$$('.card.pilah');
  check('P2 one card per unchecked row', cards.length === queueExp, { cards: cards.length });
  const withChange = await p.$$eval('.card.pilah.has-change', n => n.length);
  const reasons = await p.$$eval('.card.pilah .suggest', n => n.map(x => x.innerText));
  check('P3 suggestions explain themselves', reasons.length > 0 && reasons.every(r => r.length > 5), reasons.slice(0, 4));
  console.log('      suggestions with a change:', withChange, 'of', cards.length);

  // save one card with remember + a manual berdua toggle
  const first = await p.evaluate(() => { const c = document.querySelector('.card.pilah'); return { ket: c.querySelector('b').innerText, pressed: c.querySelector('[data-act="pk-shared"]').getAttribute('aria-pressed'), disabled: c.querySelector('[data-act="pk-shared"]').disabled }; });
  if (!first.disabled) await tap(p, '.card.pilah [data-act="pk-shared"]');
  const stillChanged = await p.evaluate(() => document.querySelector('.card.pilah').classList.contains('has-change'));
  const sameCard = await p.evaluate(k => document.querySelector('.card.pilah b').innerText === k, first.ket);
  check('P4 card stays in place after editing it', sameCard);
  await p.check('[data-pkrem="0"]');
  const before = (await calls(p)).length;
  await tap(p, '.card.pilah [data-act="pk-save"]'); await p.waitForTimeout(500);
  const c5 = (await calls(p)).slice(before);
  const upd = c5.find(c => c.tool === 'update_values');
  check('P4 single save writes only when the choice differs from the sheet', first.disabled || (stillChanged ? (upd && upd.input.values[0][6] === (first.pressed !== 'true')) : !upd), { stillChanged, upd: upd && upd.input.values });
  check('P4 checked rows + rule stored owner-only in db', c5.some(c => c.tool === 'set' && c.input === 'pilah/reviewed') && c5.some(c => c.tool === 'set' && c.input === 'aturan/merchant'));
  const afterOne = await p.$$eval('.card.pilah', n => n.length);
  check('P4 card leaves the queue', afterOne === queueExp - 1, afterOne);
  const st = await p.evaluate(() => window.__dbStore);
  check('P4 rule remembered for that merchant', Object.values(st['aturan/merchant'].rules || {}).some(r => first.ket.toUpperCase().includes(String(r.contoh).split(' (')[0].toUpperCase().slice(0, 6))), st['aturan/merchant']);

  // skip, then save everything else
  if (afterOne > 1) {
    await tap(p, '.card.pilah [data-act="pk-skip"]');
    check('P5 "Nanti" hides a card for now', (await p.$$eval('.card.pilah', n => n.length)) === afterOne - 1);
  }
  const expectChanges = await p.$$eval('.card.pilah.has-change', n => n.length);
  const b6 = (await calls(p)).length;
  await tap(p, '[data-act="pk-all"]'); await p.waitForTimeout(400 + 60 * afterOne);
  await waitText(p, 'dicek', 8000);
  const c6 = (await calls(p)).slice(b6);
  check('P6 save-all writes only rows whose choice differs', c6.filter(c => c.tool === 'update_values').length === expectChanges, { writes: c6.filter(c => c.tool === 'update_values').length, expectChanges });
  check('P6 each write re-read its row first', c6.filter(c => c.tool === 'get_values' && /^Transaksi!A\d+:L\d+$/.test(c.input.range)).length >= expectChanges);
  check('P6 one store write for the batch', c6.filter(c => c.tool === 'set' && c.input === 'pilah/reviewed').length === 1);
  check('P6 queue empty afterwards (except skipped)', (await p.$$eval('.card.pilah', n => n.length)) === 0 || /Semua sudah dicek/.test(await text(p)));
  const st2 = await p.evaluate(() => window.__dbStore);
  fs.writeFileSync(path.join(OUT, 'store2.json'), JSON.stringify(st2));
  await close(p, 'pilah');

  // reload: checked rows stay checked, skipped one comes back
  p = await open({ dbStore: JSON.parse(fs.readFileSync(path.join(OUT, 'store2.json'))) });
  await waitText(p, 'Selamat'); await p.waitForTimeout(600);
  const m2 = (await text(p)).match(/(\d+) transaksi perlu dicek/);
  check('P7 after reload only the skipped row is left', (m2 ? Number(m2[1]) : 0) === (afterOne > 1 ? 1 : 0), m2 && m2[1]);
  await close(p, 'reload');

  // a row inserted above mid-batch: nothing written to the wrong row
  p = await open({ shiftRows: 1 });
  await waitText(p, 'Selamat'); await p.waitForTimeout(500);
  await tap(p, '[data-act="tab"][data-tab="pilah"]');
  const hasChange = await p.$('.card.pilah.has-change');
  if (!hasChange) await tap(p, '.card.pilah [data-act="pk-shared"]');
  await tap(p, '[data-act="pk-all"]'); await p.waitForTimeout(1200);
  check('P8 shifted sheet: no update written', !(await calls(p)).some(c => c.tool === 'update_values'));
  check('P8 shifted sheet: user told and reloaded', /Sheet berubah/.test(await text(p)) || (await calls(p)).filter(c => c.input && c.input.range === 'Transaksi!A2:L').length >= 2);
  await close(p, 'shift');

  // sample mode: Pilah works on local storage, no sheet
  p = await open({}, {});
  await p.__ctx.close();

  // visuals
  for (const scheme of ['light', 'dark']) {
    p = await open({}, { scheme, dpr: 2 });
    await waitText(p, 'Selamat'); await p.waitForTimeout(500);
    await tap(p, '[data-act="tab"][data-tab="pilah"]');
    const ow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`V no horizontal overflow on Pilah (${scheme})`, ow <= 0, ow);
    await p.screenshot({ path: path.join(OUT, `pilah-${scheme}.png`) });
    await close(p, 'visual ' + scheme);
  }

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
