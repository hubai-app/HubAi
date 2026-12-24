const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, nativeTheme, dialog, clipboard, systemPreferences, Notification } = require('electron');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const { LANGS, translate } = require('./i18n');
const LIMIT = require('./limit');
let limited = {}; // account col limite raggiunto: { id: { text, until, time } }
const ignored = {}; // avvisi già scaduti o tolti a mano: non contano di nuovo
const save = (name, value) => { fs.writeFileSync(data(name + '.tmp'), JSON.stringify(value)); fs.renameSync(data(name + '.tmp'), data(name)); };
const storeLimits = () => save('limits.json', limited);

// Notifica di Windows quando il limite di un account scade
const notices = new Set(); // tenute in memoria, altrimenti il clic si perde
function announce(id, exact) {
  const a = find(id);
  if (!a || !Notification.isSupported()) return;
  const n = new Notification({ title: 'HubAI', body: t(exact ? 'backMsg' : 'backGuess', { n: a.name }), icon: iconPath(iconName()) });
  notices.add(n);
  n.on('click', () => { notices.delete(n); if (win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (!covered) select(id); });
  n.show();
}

// Legge dall'avviso l'orario di ripristino. Senza orario: 5 ore (sessione) o 24 ore (settimanale)
function limitInfo(text) {
  const long = /week|settiman|hebdo|недел|周/i.test(text);
  const m = !long && text.match(/(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)|(\d{1,2})[:h](\d{2})/i);
  if (!m) return { text, until: Date.now() + (long ? 24 : 5) * 3600000 };
  let h = Number(m[1] ?? m[4]);
  const min = Number(m[2] ?? m[5] ?? 0);
  if (m[3]) h = h % 12 + (/p/i.test(m[3]) ? 12 : 0);
  const d = new Date(); d.setHours(h, min, 0, 0);
  if (d <= Date.now()) d.setDate(d.getDate() + 1);
  return { text, until: d.getTime(), time: true }; // time: l'orario era scritto nell'avviso
}
function release(id) {
  if (!limited[id]) return;
  ignored[id] = limited[id].text; delete limited[id]; storeLimits();
}

const URLS = { claude: 'https://claude.ai', gemini: 'https://gemini.google.com/app', chatgpt: 'https://chatgpt.com' };
const LABEL = { claude: 'Claude', chatgpt: 'GPT', gemini: 'Gemini' };
const LOGIN = /(^|\.)(claude\.ai|anthropic\.com|google\.com|openai\.com|chatgpt\.com|apple\.com|microsoftonline\.com|live\.com)$/;
// Solo le tre AI possono chiedere camera, microfono e notifiche
const isAI = url => { try { const u = new URL(url); return u.protocol === 'https:' && ['claude.ai', 'chatgpt.com', 'gemini.google.com'].includes(u.hostname); } catch { return false; } };
const media = new Set();
// Icona natalizia dal 1° dicembre al 10 gennaio
const iconName = () => { const d = new Date(); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 10) ? 'icon-xmas.ico' : 'icon.ico'; };
let shownIcon;
const iconPath = name => path.join(app.isPackaged ? process.resourcesPath : __dirname, name);
function seasonIcon() {
  const name = iconName();
  if (name === shownIcon) return;
  shownIcon = name;
  win.setIcon(iconPath(name));
  if (process.platform !== 'win32' || !app.isPackaged) return;
  // Aggiorna anche le scorciatoie sul desktop e nel menu Start
  for (const dir of [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs')]) {
    try {
      const link = path.join(dir, 'HubAI.lnk');
      shell.writeShortcutLink(link, 'update', { ...shell.readShortcutLink(link), icon: iconPath(name), iconIndex: 0 });
    } catch { /* scorciatoia assente */ }
  }
}
const PERMS = ['media', 'clipboard-sanitized-write', 'fullscreen', 'notifications'];
const LINK = ['claude.ai', 'chatgpt.com', 'auth.openai.com', 'gemini.google.com', 'accounts.google.com'];
let prefs = { auto: true };
let covered = false; // schermata della lingua aperta
let splash = true; // animazione di avvio in corso
let plainLook = false; // schermate senza tema natalizio
const visible = v => v.ready && !covered && !splash;
const t = (key, vars) => translate(prefs.lang, key, vars);
const locale = () => (LANGS.find(l => l.id === prefs.lang) || LANGS[0]).locale;
// Ora: 24 ore in italiano, AM/PM nelle altre lingue, finché non si sceglie nelle Impostazioni
const hour24 = () => prefs.hour24 ?? prefs.lang === 'it';
const clock = ms => new Date(ms).toLocaleTimeString(locale(), { hour: hour24() ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: hour24() ? 'h23' : 'h12' });
// L'orario si formatta al momento, così segue lingua e impostazione
const shownLimits = () => Object.fromEntries(Object.entries(limited).map(([id, l]) => [id, l.time ? { ...l, time: clock(l.until) } : l]));
const BAR = 70, BAR_SHUT = 22; // casella unica sotto le chat affiancate: aperta o abbassata
const SIDEBAR = 270, TOP = 48, GAP = 6;
let tabs = [];
const titles = {}, lastUrl = {};
const lastOf = {}; // ultimo account aperto in ogni sezione (Claude, GPT, Gemini)
const MAX_LIVE = 1; // pagine tenute in memoria: meno = consumo più basso
const views = new Map();
let win, accounts, vault, current, open = true, section = 'claude';
// Seconda chat affiancata. current è sempre quella su cui stai lavorando, a sinistra o a destra
let split = null, currentRight = false;

const data = f => path.join(app.getPath('userData'), f);
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const store = () => save('accounts.json', accounts);
const clean = s => String(s).replace(/[\\/:*?"<>|#^[\]\n\r]/g, ' ').trim().replace(/\.+$/, '').slice(0, 60) || 'chat';
const folder = a => path.join(vault, 'HubAI', LABEL[a.type], clean(a.name));
const find = id => accounts.find(a => a.id === id);
const sorted = type => accounts.filter(a => a.type === type).sort((a, b) => !!b.pinned - !!a.pinned);

// Usa la vault Obsidian già esistente; se non c'è, ne crea una in Documenti
function findVault() {
  const saved = readJson(data('vault.json'));
  if (saved && fs.existsSync(saved)) return saved;
  const cfg = readJson(path.join(app.getPath('appData'), 'obsidian', 'obsidian.json'));
  const found = Object.values(cfg?.vaults || {}).filter(v => fs.existsSync(v.path))
    .sort((a, b) => !!b.open - !!a.open || b.ts - a.ts)[0];
  const dir = found ? found.path : path.join(app.getPath('documents'), 'HubAI-Vault');
  if (!found) fs.mkdirSync(path.join(dir, '.obsidian'), { recursive: true });
  fs.writeFileSync(data('vault.json'), JSON.stringify(dir));
  return dir;
}
const makeFolders = () => accounts.forEach(a => fs.mkdirSync(folder(a), { recursive: true }));

async function saveChat(id, v = views.get(id), why = {}) {
  const a = find(id);
  if (!a || !v) return false;
  const url = v.webContents.getURL();
  const m = url.match(/\/(chat|c|app)\/([\w-]{8,})/);
  if (!m) return false;
  why.r = 'timeout';
  try {
    const page = await Promise.race([
      // Se "main" manca o è quasi vuoto, legge tutta la pagina
      v.webContents.executeJavaScript('(() => { const m = document.querySelector("main"), x = m ? m.innerText : ""; return { title: document.title, text: x.trim().length >= 40 ? x : document.body.innerText }; })()'),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10000))
    ]);
    if (page.text.trim().length < 40) { why.r = 'empty'; return false; }
    const dir = folder(a), tag = `(${m[2].slice(-8)}).md`;
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, fs.readdirSync(dir).find(f => f.endsWith(tag)) || `${clean(page.title)} ${tag}`);
    const body = `---\naccount: ${JSON.stringify(a.name)}\nurl: ${url}\n---\n\n${page.text}\n`;
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== body) fs.writeFileSync(file, body);
    return file;
  } catch (e) { why.r = e.code || e.message; return false; }
}

const autoSave = (id, v) => prefs.auto ? saveChat(id, v) : Promise.resolve();

function layout(offset = 0) {
  const [w, h] = win.getContentSize();
  const x = open ? SIDEBAR : GAP;
  const width = Math.max(w - x - GAP, 0), height = Math.max(h - TOP - GAP, 0);
  const half = Math.max(Math.floor((width - GAP) / 2), 0);
  const place = (id, right) => views.get(id)?.setBounds({ x: x + offset + (split && right ? half + GAP : 0), y: TOP, width: split ? half : width, height: split ? Math.max(height - (prefs.duoShut ? BAR_SHUT : BAR), 0) : height });
  place(current, currentRight);
  if (split) place(split, !currentRight);
}

// Fa scivolare la pagina al suo posto (la dimensione cambia una volta sola)
let timer;
function glide(from) {
  clearInterval(timer);
  if (systemPreferences.getAnimationSettings().prefersReducedMotion) return layout();
  const start = Date.now();
  layout(from);
  timer = setInterval(() => {
    const t = Math.min((Date.now() - start) / 220, 1);
    layout(Math.round(from * (1 - t) ** 3));
    if (t === 1) clearInterval(timer);
  }, 16);
}

function create(a) {
  const ses = session.fromPartition('persist:' + a.id);
  // Chiede ai siti la lingua scelta
  ses.setUserAgent(ses.getUserAgent().replace(/ (Electron|HubAI|hub-ai)\/\S+/gi, ''), `${locale()},${locale().slice(0, 2)},en`);
  ses.setPermissionRequestHandler(async (wc, p, done, d) => {
    if (!isAI(d.requestingUrl) || !PERMS.includes(p)) return done(false);
    if (p !== 'media') return done(true);
    // Camera e microfono: chiede conferma, ricordata fino alla chiusura di HubAI
    const host = new URL(d.requestingUrl).hostname;
    if (!media.has(a.id + host)) {
      const r = await dialog.showMessageBox(win, { type: 'question', buttons: [t('cancel'), t('allow')], defaultId: 0, cancelId: 0, message: t('mediaAsk', { n: host }) });
      if (r.response === 1) media.add(a.id + host);
    }
    done(media.has(a.id + host));
  });
  ses.setPermissionCheckHandler((wc, p, origin) => isAI(origin) && (p !== 'media' || media.has(a.id + new URL(origin).hostname)));
  const v = new WebContentsView({ webPreferences: { session: ses, spellcheck: false } });
  v.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank') return { action: 'allow' };
    let u;
    try { u = new URL(url); } catch { return { action: 'deny' }; }
    if (u.protocol !== 'https:') return { action: 'deny' };
    if (LOGIN.test(u.hostname)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  v.setBackgroundColor('#141414');
  v.setBorderRadius?.(12);
  // Ricorda pagina e titolo della chat, così la scheda riapre dove eri
  const track = () => {
    const url = v.webContents.getURL();
    if (!url || new URL(url).hostname !== new URL(URLS[a.type]).hostname) return;
    lastUrl[a.id] = url;
    titles[a.id] = /\/(chat|c|app)\/[\w-]{8,}/.test(url)
      ? v.webContents.getTitle().replace(/\s*[-|–]\s*(Claude|ChatGPT|Google Gemini|Gemini)$/, '') : '';
    push();
  };
  for (const ev of ['page-title-updated', 'did-navigate', 'did-navigate-in-page']) v.webContents.on(ev, track);
  keys(v.webContents);
  // Cliccando nell'altra chat affiancata, diventa quella attiva
  v.webContents.on('focus', () => {
    if (a.id !== split || !current) return;
    [current, split] = [split, current]; currentRight = !currentRight; section = a.type;
    push();
  });
  // Pagina nascosta finché non è pronta: sotto si vede il caricamento
  v.ready = false;
  v.setVisible(false);
  const show = () => {
    if (v.ready || win.isDestroyed()) return;
    v.ready = true; v.setVisible(visible(v)); push();
  };
  v.webContents.once('did-stop-loading', () => setTimeout(show, 150));
  setTimeout(show, 8000);
  v.webContents.loadURL(lastUrl[a.id] || URLS[a.type]);
  return v;
}

function unload(id) {
  const v = views.get(id);
  if (!v) return;
  views.delete(id);
  win.contentView.removeChildView(v);
  autoSave(id, v).finally(() => v.webContents.close());
}

function detach() {
  if (!views.has(current)) return;
  const id = current;
  setTimeout(() => autoSave(id), 500);
  win.contentView.removeChildView(views.get(current));
}

// Mette in finestra la pagina di un account, caricandola se serve
function attach(id) {
  const v = views.get(id) || create(find(id));
  views.delete(id); views.set(id, v); // l'ultima usata va in fondo
  win.contentView.addChildView(v);
  v.setVisible(visible(v));
}
// Tiene in memoria solo le pagine visibili: una, o due se affiancate
function trim() {
  while (views.size > (split ? MAX_LIVE + 1 : MAX_LIVE)) unload([...views.keys()].find(k => k !== current && k !== split));
}

function select(id) {
  const a = find(id);
  if (!a) return;
  if (!tabs.includes(id)) tabs.push(id);
  if (id === split) { split = current; currentRight = !currentRight; } // è già a schermo: cambia solo quella attiva
  else if (id !== current) detach();
  current = id; section = a.type;
  attach(id);
  trim();
  layout();
  push();
}

function beside(id) {
  if (!id) { const old = split; split = null; if (old) unload(old); layout(); return push(); }
  if (!find(id) || !current || id === current) return;
  if (!tabs.includes(id)) tabs.push(id);
  if (!split) currentRight = false;
  split = id;
  attach(id);
  trim();
  layout();
  push();
}

function showSection(type) {
  if (!URLS[type]) return;
  const last = [...views.keys()].reverse().find(id => find(id)?.type === type) || find(lastOf[type])?.id || sorted(type)[0]?.id;
  if (last) return select(last);
  beside(null); detach(); current = null; section = type; push();
}

const state = () => ({ limit: !!limited[current], limits: shownLimits(), split, duoShut: !!prefs.duoShut, tabs: tabs.map(id => ({ id, title: titles[id] })), accounts, current, open, section, vault, loading: views.get(current)?.ready === false });
const push = () => { if (!win.isDestroyed()) { win.webContents.send('state', state()); remember(); } };
let lastSession = '';
function remember() {
  if (find(current)) lastOf[find(current).type] = current;
  const s = { tabs, current, split, right: currentRight, section, lastOf, urls: lastUrl, titles };
  const j = JSON.stringify(s);
  if (j !== lastSession) { lastSession = j; save('session.json', s); }
}
const sameSite = (a, url) => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === new URL(URLS[a.type]).hostname; } catch { return false; } };
function restoreSession() {
  const s = readJson(data('session.json'));
  if (!s || covered) return showSection('claude');
  Object.assign(lastOf, s.lastOf);
  for (const [id, url] of Object.entries(s.urls || {})) if (find(id) && sameSite(find(id), url)) lastUrl[id] = url;
  Object.assign(titles, s.titles);
  tabs = (s.tabs || []).filter(find);
  if (!find(s.current)) return showSection(URLS[s.section] ? s.section : 'claude');
  select(s.current);
  if (find(s.split) && s.split !== s.current) { beside(s.split); if (s.right) { currentRight = true; layout(); } }
}
const toggle = () => { open = !open; push(); glide(open ? -SIDEBAR : SIDEBAR); };

function closeTab(id) {
  const i = tabs.indexOf(id);
  if (i < 0) return;
  tabs.splice(i, 1);
  if (id === split) return beside(null);
  unload(id);
  if (id !== current) return push();
  if (split) return promote();
  current = null;
  const next = tabs[i] || tabs[i - 1];
  if (next) select(next); else push();
}

// Chiusa la chat attiva, quella affiancata prende tutto lo spazio
function promote() {
  current = split; split = null; section = find(current).type;
  layout(); push();
}

function keys(wc) {
  wc.on('before-input-event', (e, i) => {
    if (covered || i.type !== 'keyDown' || !i.control || i.alt) return;
    const a = sorted(section)[Number(i.key) - 1];
    if (a) { e.preventDefault(); select(a.id); }
    else if (i.key.toLowerCase() === 'w') { e.preventDefault(); if (current) closeTab(current); }
    else if (i.key.toLowerCase() === 'k' && !i.shift) { e.preventDefault(); if (!splash) { win.webContents.focus(); win.webContents.send('palette'); } }
    else if (i.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); }
  });
}

const on = (name, fn) => ipcMain.handle(name, async (e, ...args) => { await fn(...args); return state(); });
on('state', () => {});
on('select', select);
on('free', id => release(id));
// Pagina ufficiale con l'utilizzo rimasto (solo Claude)
on('usage', id => { select(id); views.get(id)?.webContents.loadURL('https://claude.ai/settings/usage'); });
// Nuovo ordine dopo il trascinamento di schede o account
on('order', (kind, ids) => {
  if (kind === 'tabs') { tabs.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)); return; }
  const moved = ids.map(find).filter(Boolean);
  accounts = accounts.map(a => ids.includes(a.id) ? moved.shift() : a); store();
});
on('close', closeTab);
on('split', beside);
on('section', showSection);
on('toggle', toggle);
on('add', name => {
  const a = { id: section + Date.now(), type: section, name: name || `${LABEL[section]} ${sorted(section).length + 1}` };
  accounts.push(a); store(); fs.mkdirSync(folder(a), { recursive: true }); select(a.id);
});
on('rename', (id, name) => {
  const a = find(id);
  if (!a || !name) return;
  const old = folder(a);
  a.name = name; store();
  try { fs.renameSync(old, folder(a)); } catch { fs.mkdirSync(folder(a), { recursive: true }); }
});
on('pin', id => { const a = find(id); if (a) { a.pinned = !a.pinned; store(); } });
on('remove', async id => {
  if (id === split) beside(null);
  unload(id);
  tabs = tabs.filter(t => t !== id);
  accounts = accounts.filter(a => a.id !== id); store();
  await session.fromPartition('persist:' + id).clearStorageData();
  if (current === id) { if (split) promote(); else { current = null; showSection(section); } }
});
on('back', () => views.get(current)?.webContents.navigationHistory.goBack());
on('forward', () => views.get(current)?.webContents.navigationHistory.goForward());
on('reload', () => views.get(current)?.webContents.reload());
ipcMain.handle('open', async (e, url) => {
  const v = views.get(current);
  let u;
  try { u = new URL(url); } catch { return t('badLink'); }
  if (!v || u.protocol !== 'https:' || !LINK.includes(u.hostname)) return t('refused');
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: [t('cancel'), t('open')], defaultId: 0, cancelId: 0,
    message: t('openIn', { n: find(current).name }), detail: t('warn') });
  if (r.response === 1) v.webContents.loadURL(u.href);
  return '';
});
ipcMain.handle('auto', (e, value) => {
  if (typeof value === 'boolean') { prefs.auto = value; save('prefs.json', prefs); }
  return prefs.auto;
});
ipcMain.handle('clock', (e, value) => {
  if (typeof value === 'boolean') { prefs.hour24 = value; save('prefs.json', prefs); push(); }
  return hour24();
});
// Lingua scelta al primo avvio, modificabile dalle Impostazioni
ipcMain.handle('lang', (e, id) => {
  if (LANGS.some(l => l.id === id)) {
    if (!prefs.lang) prefs.seen = app.getVersion(); // nuova installazione: niente novità
    prefs.lang = id; save('prefs.json', prefs);
    for (const v of views.values()) v.webContents.session.setUserAgent(v.webContents.session.getUserAgent(), `${locale()},${locale().slice(0, 2)},en`);
    push();
  }
  return prefs.lang || null;
});
// Mostra o nasconde la pagina e colora i tasti della finestra come la schermata sopra
function refresh() {
  for (const v of views.values()) v.setVisible(visible(v));
  const on = (covered || splash) && !plainLook;
  try { win.setTitleBarOverlay({ color: on ? (splash ? '#2c0710' : '#4a0d1a') : '#202020', symbolColor: on ? '#ffd166' : '#cccccc', height: TOP - 1 }); } catch {}
}
ipcMain.handle('cover', (e, on, plain) => { covered = !!on; plainLook = !!plain; refresh(); });
ipcMain.handle('splash', (e, on, plain) => { splash = !!on; if (on) plainLook = !!plain; refresh(); });

// Casella Ctrl+K: la pagina si nasconde finché è aperta
ipcMain.handle('palette', (e, on) => {
  covered = !!on; plainLook = true; refresh();
  if (!on) views.get(current)?.webContents.focus();
});
const chats = () => path.join(vault, 'HubAI');
ipcMain.handle('search', async (e, query) => {
  const q = String(query).trim().toLowerCase();
  if (q.length < 2) return [];
  const names = await fs.promises.readdir(chats(), { recursive: true }).catch(() => []);
  const hits = [];
  for (const name of names.filter(n => n.endsWith('.md'))) {
    const file = path.join(chats(), name);
    try {
      const body = (await fs.promises.readFile(file, 'utf8')).replace(/^---[\s\S]*?\n---\n/, '').replace(/\s+/g, ' ');
      const title = path.basename(name, '.md').replace(/ \([\w-]{8}\)$/, '');
      const i = body.toLowerCase().indexOf(q);
      if (i < 0 && !title.toLowerCase().includes(q)) continue;
      hits.push({ file, title, account: path.basename(path.dirname(file)), snippet: body.slice(Math.max(i - 30, 0), Math.max(i, 0) + 70), time: (await fs.promises.stat(file)).mtimeMs });
    } catch { /* file sparito o illeggibile */ }
  }
  return hits.sort((a, b) => b.time - a.time).slice(0, 20);
});
// Riapre la chat nel suo account; se l'account non c'è più, apre il file salvato
ipcMain.handle('openChat', async (e, file) => {
  const f = path.resolve(String(file));
  if (!f.startsWith(path.resolve(chats()) + path.sep) || !f.endsWith('.md')) return;
  const url = fs.readFileSync(f, 'utf8').match(/^url: (https:\/\/\S+)$/m)?.[1];
  const a = accounts.find(x => path.resolve(folder(x)) === path.dirname(f));
  if (!a || !url || new URL(url).hostname !== new URL(URLS[a.type]).hostname) return shell.openPath(f);
  const v = views.get(a.id);
  if (!v) lastUrl[a.id] = url;
  else if (v.webContents.getURL() !== url) { await autoSave(a.id, v); v.webContents.loadURL(url); }
  select(a.id);
});

// Controlla e scarica da solo, in background: al clic resta solo da installare
let upd = {}, checking = false, installing = false;
const updInfo = () => ({ ...upd, current: app.getVersion() });
const setUpd = v => { upd = v; if (win && !win.isDestroyed()) win.webContents.send('update', updInfo()); };
autoUpdater.on('update-available', i => setUpd({ status: 'loading', version: i.version, percent: 0 }));
autoUpdater.on('download-progress', p => {
  const percent = Math.floor(p.percent);
  if (percent !== upd.percent) setUpd({ ...upd, percent });
});
autoUpdater.on('update-downloaded', i => setUpd({ status: 'ready', version: i.version }));
// Se l'installazione non parte, il pulsante non resta bloccato
autoUpdater.on('error', () => { if (installing) { installing = false; setUpd({ status: 'error' }); } });

async function checkUpdate() {
  if (!app.isPackaged || upd.status === 'ready' || upd.status === 'installing') return '';
  if (checking) return t('checking');
  checking = true;
  let msg = '';
  try {
    autoUpdater.setFeedURL({ provider: 'github', owner: 'hubai-app', repo: 'HubAi', });
    const r = await autoUpdater.checkForUpdates();
    if (r?.isUpdateAvailable) await r.downloadPromise;
    else { setUpd({}); msg = t('upToDate', { v: r?.updateInfo?.version || '?' }); }
  } catch (e) {
    msg = t('checkFailed', { r: String(e?.code || e?.message || e).split('\n')[0].slice(0, 120) });
    if (upd.status === 'loading') setUpd({ status: 'error' });
    // Senza connessione non mostra nulla: riprova al prossimo giro
  }
  checking = false;
  return msg;
}
ipcMain.handle('check', () => checkUpdate());
ipcMain.handle('update', async () => {
  if (upd.status === 'error') { setUpd({}); checkUpdate(); return; }
  if (upd.status !== 'ready') return;
  installing = true;
  setUpd({ ...upd, status: 'installing' });
  await autoSave(current);
  autoUpdater.quitAndInstall(true, true);
});
ipcMain.handle('updateState', updInfo);
on('vaultOpen', () => shell.openPath(vault));
on('vaultChange', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath: vault });
  if (r.canceled) return;
  vault = r.filePaths[0]; fs.writeFileSync(data('vault.json'), JSON.stringify(vault)); makeFolders(); push();
});
on('note', async () => {
  const v = views.get(current);
  if (!v) return;
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], defaultPath: vault, filters: [{ name: t('notes'), extensions: ['md', 'txt'] }] });
  if (r.canceled) return;
  const text = fs.readFileSync(r.filePaths[0], 'utf8');
  clipboard.writeText(text);
  v.webContents.focus();
  v.webContents.insertText(text);
});
ipcMain.handle('save', async () => !!await saveChat(current));

// Salva la chat aperta e la inserisce in una chat nuova di un altro account (l'invio resta all'utente)
const COMPOSER = `(() => {
  const box = [...document.querySelectorAll('[contenteditable="true"], textarea')].find(e => e.offsetParent && e.clientWidth > 200);
  if (box) box.focus();
  return !!box;
})()`;
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
ipcMain.handle('continue', async (e, id) => {
  const a = find(id);
  if (!a || id === current) return t('openFirst');
  const why = {};
  const file = await saveChat(current, views.get(current), why);
  if (!file) return why.r ? t('readFail', why) : t('openFirst');
  const text = `${t('contPrompt')}\n\n${fs.readFileSync(file, 'utf8').replace(/^---[\s\S]*?\n---\n\n/, '')}`;
  clipboard.writeText(text);
  const old = views.get(id);
  if (old) await autoSave(id, old); // prima salva la chat che l'altro account aveva aperta
  delete lastUrl[id]; titles[id] = ''; // l'altro account parte da una chat nuova
  select(id);
  const v = views.get(id);
  if (old) await v.webContents.loadURL(URLS[a.type]).catch(() => {});
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if (current !== id || views.get(id) !== v) break;
    if (!v.ready || v.webContents.isLoading() || new URL(v.webContents.getURL() || 'about:blank').hostname !== new URL(URLS[a.type]).hostname) continue;
    if (!await v.webContents.executeJavaScript(COMPOSER).catch(() => false)) continue;
    v.webContents.focus();
    await v.webContents.insertText(text);
    return t('inserted');
  }
  return t('paste');
});

// Inserisce lo stesso testo nelle due chat; l'invio resta all'utente
ipcMain.handle('both', async (e, text) => {
  if (!split || typeof text !== 'string' || !text.trim()) return 0;
  const ids = [current, split];
  let done = 0;
  for (const id of ids) {
    const v = views.get(id);
    if (!v?.ready || !sameSite(find(id), v.webContents.getURL())) continue;
    if (!await v.webContents.executeJavaScript(COMPOSER).catch(() => false)) continue;
    v.webContents.focus();
    await v.webContents.insertText(text.slice(0, 20000));
    done++;
  }
  views.get(ids[0])?.webContents.focus();
  return done;
});
// Tira su o abbassa la casella delle due chat, e se lo ricorda
ipcMain.handle('duobar', (e, shut) => {
  prefs.duoShut = !!shut; save('prefs.json', prefs); layout(); push();
});
ipcMain.handle('news', (e, seen) => {
  if (!prefs.lang || prefs.seen === app.getVersion()) return false;
  if (seen) { prefs.seen = app.getVersion(); save('prefs.json', prefs); }
  return true;
});

// Meno processi e meno cache
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');
app.commandLine.appendSwitch('disk-cache-size', String(80 * 1024 * 1024));

if (process.platform === 'win32') app.setAppUserModelId('local.hubai'); // serve alle notifiche
const first = app.requestSingleInstanceLock();
if (!first) app.quit();
app.on('second-instance', () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
app.whenReady().then(() => {
  if (!first) return;
  prefs = readJson(data('prefs.json')) || prefs;
  accounts = readJson(data('accounts.json'));
  if (!accounts) {
    accounts = [1, 2, 3, 4, 5].map(n => ({ id: 'claude' + n, name: 'Claude ' + n, type: 'claude' }));
    accounts.push({ id: 'gemini1', name: 'Gemini 1', type: 'gemini' }, { id: 'chatgpt1', name: 'GPT 1', type: 'chatgpt' });
    store();
  }
  vault = findVault(); makeFolders();
  covered = !prefs.lang; // primo avvio: prima si sceglie la lingua
  limited = readJson(data('limits.json')) || {};
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1300, height: 850, minWidth: 900, minHeight: 600, autoHideMenuBar: true, backgroundColor: '#202020', icon: iconPath(iconName()),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#202020', symbolColor: '#cccccc', height: TOP - 1 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false }
  });
  // La finestra mostra solo l'interfaccia locale: niente navigazione né popup
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Repository pubblico: il token delle versioni precedenti non serve più
  fs.rmSync(data('token.bin'), { force: true });
  win.loadFile('index.html');
  // Cerca aggiornamenti appena si apre e poi ogni ora
  win.webContents.once('did-finish-load', checkUpdate);
  setInterval(checkUpdate, 60 * 60000);
  // Ferma le animazioni solo quando esci dall'app, non quando scrivi nella chat
  win.on('blur', () => win.webContents.send('idle', true));
  win.on('focus', () => win.webContents.send('idle', false));
  keys(win.webContents);
  seasonIcon();
  setInterval(seasonIcon, 60 * 60000);
  win.on('resize', () => layout());
  // Ridotta a icona da 5 minuti: chiude le pagine; le ricarica quando torni
  let idle;
  win.on('minimize', () => {
    idle = setTimeout(() => [...views].forEach(([id, v]) => { if (!v.webContents.isCurrentlyAudible()) unload(id); }), 2 * 60000);
  });
  win.on('restore', () => {
    clearTimeout(idle);
    if (current && !views.has(current)) select(current);
    if (split && !views.has(split)) { attach(split); layout(); }
  });
  win.once('close', e => { if (installing) return; e.preventDefault(); Promise.all([current, split].map(id => autoSave(id))).finally(() => win.destroy()); });
  setInterval(() => { if (win.isFocused()) [current, split].forEach(id => autoSave(id)); }, 120000);
  // Controlla se l'account aperto ha finito l'utilizzo
  setInterval(async () => {
    if (win.isDestroyed()) return;
    const expired = Object.keys(limited).filter(id => limited[id].until <= Date.now());
    if (expired.length) { expired.forEach(id => { const exact = !!limited[id].time; release(id); announce(id, exact); }); push(); }
    for (const id of [current, split]) {
      const v = views.get(id);
      if (!v || !v.ready || covered || !win.isFocused()) continue;
      const hit = await v.webContents.executeJavaScript(LIMIT).catch(() => null);
      if (!hit || limited[id] || ignored[id] === hit) continue;
      limited[id] = limitInfo(hit); storeLimits(); push();
    }
  }, 4000);
  restoreSession();
  // Se l'interfaccia non chiude l'animazione, la pagina compare comunque
  setTimeout(() => { if (splash) { splash = false; refresh(); } }, 12000);
});
app.on('window-all-closed', () => app.quit());
