// Shared bracket on Firebase. Everyone can read brackets/<id>/state; only devices that
// proved the bracket's secret key (editors/<id>/<uid>) may write it. The key itself lives
// under keys/<id>, which nobody can read; the rules compare against it.
window.GMBracket = (() => {
  const LAST = 'gm-bracket-last';
  let db = null, auth = null;

  function randomString(len) {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    const buf = new Uint32Array(len);
    crypto.getRandomValues(buf);
    return Array.from(buf, n => chars[n % chars.length]).join('');
  }

  function init() {
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !window.firebase?.auth) return false;
    if (db) return true;
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    db = firebase.database();
    auth = firebase.auth();
    if (cfg.emulatorHost) {
      const [host, port] = cfg.emulatorHost.split(':');
      try { db.useEmulator(host, +port); } catch (e) {}
    }
    if (cfg.authEmulator) auth.useEmulator(cfg.authEmulator);
    return true;
  }

  async function uid() {
    if (auth.currentUser) return auth.currentUser.uid;
    const existing = await new Promise(resolve => {
      const off = auth.onAuthStateChanged(user => { off(); resolve(user); });
    });
    if (existing) return existing.uid;
    return (await auth.signInAnonymously()).user.uid;
  }

  function keyFor(id) {
    try { return localStorage.getItem('gm-bracket-key-' + id); } catch (e) { return null; }
  }

  function remember(id, key) {
    try {
      localStorage.setItem('gm-bracket-key-' + id, key);
      localStorage.setItem(LAST, id);
    } catch (e) {}
  }

  async function claim(id, key) {
    const me = await uid();
    await db.ref(`editors/${id}/${me}`).set(key);
    remember(id, key);
  }

  return {
    init,
    keyFor,
    last() {
      try { return localStorage.getItem(LAST); } catch (e) { return null; }
    },
    async create(state) {
      const me = await uid();
      for (let attempt = 0; attempt < 5; attempt++) {
        const id = randomString(8), key = randomString(24);
        try {
          await db.ref(`keys/${id}`).set(key);
        } catch (e) {
          if (e.code === 'PERMISSION_DENIED') continue;
          throw e;
        }
        await db.ref(`editors/${id}/${me}`).set(key);
        remember(id, key);
        await this.save(id, state);
        return id;
      }
      throw new Error('create failed');
    },
    claim,
    async save(id, state) {
      await db.ref(`brackets/${id}/state`).set({ json: JSON.stringify(state), u: firebase.database.ServerValue.TIMESTAMP });
    },
    async read(id) {
      const v = (await db.ref(`brackets/${id}/state`).once('value')).val();
      return v ? JSON.parse(v.json) : null;
    },
    watch(id, cb) {
      db.ref(`brackets/${id}/state`).on('value',
        s => { const v = s.val(); cb(v ? JSON.parse(v.json) : null); },
        () => cb(undefined));
    },
    link(id, key) {
      const url = new URL('bracket.html', location.href);
      url.search = '?b=' + id + (key ? '&k=' + key : '');
      return url.href;
    }
  };
})();
