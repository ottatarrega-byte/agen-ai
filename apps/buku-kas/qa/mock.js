// Injected before the page: a fake window.claude that mimics the artifact runtime (mcp, sample, db, user).
(() => {
  const cfg = window.__CFG || {};
  const fx = JSON.parse(JSON.stringify(window.__FIXTURE));
  const calls = window.__calls = [];
  const store = window.__dbStore = cfg.dbStore ? JSON.parse(JSON.stringify(cfg.dbStore)) : {};   // keyed by full doc path
  let failQueue = (cfg.failQueue || []).slice();
  const delay = ms => new Promise(r => setTimeout(r, ms));
  const err = (code, extra) => Object.assign({ code, message: code }, extra || {});

  function rangeValues(range) {
    if (range === 'Transaksi!A2:L') return fx.tx;
    const m = range.match(/^Transaksi!A(\d+):L(\d+)$/);
    if (m) { const r = Number(m[1]) - 2 + (cfg.shiftRows || 0); return fx.tx[r] ? [fx.tx[r]] : []; }
    if (range.startsWith('Pengaturan!')) return fx.peng;
    if (range.startsWith('Dashboard!')) return fx.dash;
    if (range.startsWith('Split!')) return fx.split;
    return [];
  }
  const mcp = {
    async callTool(server, tool, input, opts) {
      calls.push({ server, tool, input: JSON.parse(JSON.stringify(input)) });
      await delay(10);
      if (failQueue.length) { const f = failQueue.shift(); if (f) throw err(f.code, f); }
      if (tool === 'get_values') return { content: [], payload: { range: input.range, values: rangeValues(input.range) } };
      if (tool === 'append_values') { input.values.forEach(v => fx.tx.push(v.map(String))); return { payload: {} }; }
      if (tool === 'update_values') {
        const m = input.range.match(/^Transaksi!([A-L])(\d+):([A-L])(\d+)$/);
        const row = Number(m[2]) - 2, c0 = m[1].charCodeAt(0) - 65;
        input.values[0].forEach((v, i) => { fx.tx[row][c0 + i] = typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v); });
        return { payload: {} };
      }
      throw err('tool_error');
    },
    async invalidate() {}
  };
  function sample() { return Promise.resolve({ text: '' }); }
  sample.json = async (prompt) => {
    calls.push({ server: 'sample', tool: 'json' });
    const today = prompt.match(/Hari ini (\d{4}-\d{2}-\d{2})/)[1];
    return [
      { ket: 'Kopi susu', nominal: 25000, kategori: 'Makan & Minum', tanggal: today, jam: '09:15', konteks: 'Pribadi', berdua: false },
      { ket: 'Sayur', nominal: 87500, kategori: 'Groceries', tanggal: today, jam: '', konteks: 'Pribadi', berdua: true }
    ];
  };
  const listeners = [];
  const notify = () => listeners.forEach(fn => fn());
  const snap = path => ({ id: path.split('/').pop(), exists: path in store, data: () => (store[path] ? JSON.parse(JSON.stringify(store[path])) : undefined), metadata: {} });
  const db = {
    doc(path) {
      return {
        id: path.split('/').pop(), path,
        async get() { calls.push({ server: 'db', tool: 'get', input: path }); return snap(path); },
        async set(data) { calls.push({ server: 'db', tool: 'set', input: path }); store[path] = JSON.parse(JSON.stringify(data)); notify(); },
        async delete() { calls.push({ server: 'db', tool: 'delete', input: path }); delete store[path]; notify(); }
      };
    },
    collection(col) {
      return {
        onSnapshot(next, onErr) {
          calls.push({ server: 'db', tool: 'onSnapshot', input: col });
          if (cfg.dbReadFail) { setTimeout(() => onErr(err(cfg.dbReadFail)), 20); return () => {}; }
          const fire = () => { const docs = Object.keys(store).filter(p => p.startsWith(col + '/') && p.split('/').length === 2).map(snap); next({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {} }); };
          listeners.push(fire); setTimeout(fire, 20);
          return () => {};
        }
      };
    }
  };
  const user = { isOwner: async () => cfg.isOwner !== false, canEdit: async () => cfg.isOwner !== false };
  const caps = { mcp: cfg.noMcp ? null : mcp, sample: cfg.noSample ? null : sample, db: cfg.noDb ? null : db, user };
  window.claude = { use: name => delay(20).then(() => (name in caps ? caps[name] : null)) };
  try { if (cfg.onboarded === false) localStorage.removeItem('bk_onboarded'); else localStorage.setItem('bk_onboarded', '1'); } catch {}
})();
