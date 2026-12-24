const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, nativeTheme, dialog, clipboard, systemPreferences, safeStorage } = require('electron');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const { LANGS, translate } = require('./i18n');
const LIMIT = require('./limit');
const limited = new Set(); // account che hanno raggiunto il limite

const URLS = { claude: 'https://claude.ai', gemini: 'https://gemini.google.com/app', chatgpt: 'https://chatgpt.com' };
const LABEL = { claude: 'Claude', chatgpt: 'GPT', gemini: 'Gemini' };
const LOGIN = /(^|\.)(claude\.ai|anthropic\.com|google\.com|openai\.com|chatgpt\.com|apple\.com|microsoftonline\.com|live\.com)$/;
// Solo le tre AI possono chiedere camera, microfono e notifiche
const isAI = url => { try { const u = new URL(url); return u.protocol === 'https:' && ['claude.ai', 'chatgpt.com', 'gemini.google.com'].includes(u.hostname); } catch { return false; } };
const PERMS = ['media', 'clipboard-sanitized-write', 'fullscreen', 'notifications'];
const LINK = ['claude.ai', 'chatgpt.com', 'auth.openai.com', 'gemini.google.com', 'accounts.google.com'];
let prefs = { auto: true };
let covered = false; // schermata della lingua aperta
const t = (key, vars) => translate(prefs.lang, key, vars);
const locale = () => (LANGS.find(l => l.id === prefs.lang) || LANGS[0]).locale;
const SIDEBAR = 270, TOP = 48, GAP = 6;
let tabs = [];
const titles = {}, lastUrl = {};
const MAX_LIVE = 1; // pagine tenute in memoria: meno = consumo più basso
const views = new Map();
let win, accounts, vault, current, open = true, section = 'claude';

const data = f => path.join(app.getPath('userData'), f);
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const store = () => fs.writeFileSync(data('accounts.json'), JSON.stringify(accounts));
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
  const v = views.get(current);
  if (!v) return;
  const [w, h] = win.getContentSize();
  const x = open ? SIDEBAR : GAP;
  v.setBounds({ x: x + offset, y: TOP, width: Math.max(w - x - GAP, 0), height: Math.max(h - TOP - GAP, 0) });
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
  ses.setPermissionRequestHandler((wc, p, done, d) => done(isAI(d.requestingUrl) && PERMS.includes(p)));
  ses.setPermissionCheckHandler((wc, p, origin) => isAI(origin));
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
  // Pagina nascosta finché non è pronta: sotto si vede il caricamento
  v.ready = false;
  v.setVisible(false);
  const show = () => {
    if (v.ready || win.isDestroyed()) return;
    v.ready = true; v.setVisible(!covered); push();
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

function select(id) {
  const a = find(id);
  if (!a) return;
  const changed = id !== current;
  if (!tabs.includes(id)) tabs.push(id);
  if (changed) detach();
  const v = views.get(id) || create(a);
  views.delete(id); views.set(id, v); // l'ultima usata va in fondo
  current = id; section = a.type;
  win.contentView.addChildView(v);
  v.setVisible(v.ready && !covered);
  while (views.size > MAX_LIVE) unload(views.keys().next().value);
  layout();
  push();
}

function showSection(type) {
  if (!URLS[type]) return;
  const last = [...views.keys()].reverse().find(id => find(id)?.type === type) || sorted(type)[0]?.id;
  if (last) return select(last);
  detach(); current = null; section = type; push();
}

const state = () => ({ limit: limited.has(current), tabs: tabs.map(id => ({ id, title: titles[id] })), accounts, current, open, section, vault, loading: views.get(current)?.ready === false });
const push = () => { if (!win.isDestroyed()) win.webContents.send('state', state()); };
const toggle = () => { open = !open; push(); glide(open ? -SIDEBAR : SIDEBAR); };

function closeTab(id) {
  const i = tabs.indexOf(id);
  if (i < 0) return;
  tabs.splice(i, 1);
  unload(id);
  if (id !== current) return push();
  current = null;
  const next = tabs[i] || tabs[i - 1];
  if (next) select(next); else push();
}

function keys(wc) {
  wc.on('before-input-event', (e, i) => {
    if (covered || i.type !== 'keyDown' || !i.control || i.alt) return;
    const a = sorted(section)[Number(i.key) - 1];
    if (a) { e.preventDefault(); select(a.id); }
    else if (i.key.toLowerCase() === 'w') { e.preventDefault(); if (current) closeTab(current); }
    else if (i.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); }
  });
}

const on = (name, fn) => ipcMain.handle(name, async (e, ...args) => { await fn(...args); return state(); });
on('state', () => {});
on('select', select);
// Nuovo ordine dopo il trascinamento di schede o account
on('order', (kind, ids) => {
  if (kind === 'tabs') { tabs.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)); return; }
  const moved = ids.map(find).filter(Boolean);
  accounts = accounts.map(a => ids.includes(a.id) ? moved.shift() : a); store();
});
on('close', closeTab);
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
  unload(id);
  tabs = tabs.filter(t => t !== id);
  accounts = accounts.filter(a => a.id !== id); store();
  await session.fromPartition('persist:' + id).clearStorageData();
  if (current === id) { current = null; showSection(section); }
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
  if (typeof value === 'boolean') { prefs.auto = value; fs.writeFileSync(data('prefs.json'), JSON.stringify(prefs)); }
  return prefs.auto;
});
// Lingua scelta al primo avvio, modificabile dalle Impostazioni
ipcMain.handle('lang', (e, id) => {
  if (LANGS.some(l => l.id === id)) {
    prefs.lang = id; fs.writeFileSync(data('prefs.json'), JSON.stringify(prefs));
    for (const v of views.values()) v.webContents.session.setUserAgent(v.webContents.session.getUserAgent(), `${locale()},${locale().slice(0, 2)},en`);
  }
  return prefs.lang || null;
});
function cover(on) {
  covered = !!on;
  const v = views.get(current);
  if (v) v.setVisible(v.ready && !covered);
  // Anche i tasti della finestra prendono il rosso della schermata
  try { win.setTitleBarOverlay({ color: covered ? '#4a0d1a' : '#202020', symbolColor: covered ? '#ffd166' : '#cccccc', height: TOP - 1 }); } catch {}
}
ipcMain.handle('cover', (e, on) => cover(on));

// Aggiornamento da GitHub privato: il token resta cifrato su questo PC
ipcMain.handle('token', (e, token) => {
  if (!token || !safeStorage.isEncryptionAvailable()) return t('tokenNot');
  fs.writeFileSync(data('token.bin'), safeStorage.encryptString(token));
  setUpd({});
  checkUpdate();
  return t('tokenSaved');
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
  let token;
  try { token = safeStorage.decryptString(fs.readFileSync(data('token.bin'))); } catch { setUpd({ status: 'token' }); return t('badToken'); }
  checking = true;
  let msg = '';
  try {
    autoUpdater.setFeedURL({ provider: 'github', owner: 'nagyadam262-oss', repo: 'HubAi', private: true, token });
    const r = await autoUpdater.checkForUpdates();
    if (r?.isUpdateAvailable) await r.downloadPromise;
    else { setUpd({}); msg = t('upToDate', { v: r?.updateInfo?.version || '?' }); }
  } catch (e) {
    msg = t('checkFailed', { r: String(e?.code || e?.message || e).split('\n')[0].slice(0, 120) });
    if (/\b(401|403|404)\b/.test(e?.message)) setUpd({ status: 'token' });
    else if (upd.status === 'loading') setUpd({ status: 'error' });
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

// Meno processi e meno cache
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');
app.commandLine.appendSwitch('disk-cache-size', String(80 * 1024 * 1024));

app.whenReady().then(() => {
  prefs = readJson(data('prefs.json')) || prefs;
  accounts = readJson(data('accounts.json'));
  if (!accounts) {
    accounts = [1, 2, 3, 4, 5].map(n => ({ id: 'claude' + n, name: 'Claude ' + n, type: 'claude' }));
    accounts.push({ id: 'gemini1', name: 'Gemini 1', type: 'gemini' }, { id: 'chatgpt1', name: 'GPT 1', type: 'chatgpt' });
    store();
  }
  vault = findVault(); makeFolders();
  covered = !prefs.lang; // primo avvio: prima si sceglie la lingua
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1300, height: 850, minWidth: 900, minHeight: 600, autoHideMenuBar: true, backgroundColor: '#202020', icon: path.join(__dirname, 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#202020', symbolColor: '#cccccc', height: TOP - 1 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false }
  });
  win.loadFile('index.html');
  // Cerca aggiornamenti appena si apre e poi ogni ora
  win.webContents.once('did-finish-load', checkUpdate);
  setInterval(checkUpdate, 60 * 60000);
  // Ferma le animazioni solo quando esci dall'app, non quando scrivi nella chat
  win.on('blur', () => win.webContents.send('idle', true));
  win.on('focus', () => win.webContents.send('idle', false));
  keys(win.webContents);
  win.on('resize', () => layout());
  // Ridotta a icona da 5 minuti: chiude le pagine; le ricarica quando torni
  let idle;
  win.on('minimize', () => {
    idle = setTimeout(() => [...views].forEach(([id, v]) => { if (!v.webContents.isCurrentlyAudible()) unload(id); }), 2 * 60000);
  });
  win.on('restore', () => {
    clearTimeout(idle);
    if (current && !views.has(current)) select(current);
  });
  win.once('close', e => { if (installing) return; e.preventDefault(); autoSave(current).finally(() => win.destroy()); });
  setInterval(() => { if (win.isFocused()) autoSave(current); }, 120000);
  // Controlla se l'account aperto ha finito l'utilizzo
  setInterval(async () => {
    const id = current, v = views.get(id);
    if (!v || !v.ready || covered || win.isDestroyed() || win.isMinimized()) return;
    const hit = await v.webContents.executeJavaScript(LIMIT).catch(() => null);
    if (hit === null || hit === limited.has(id)) return;
    limited[hit ? 'add' : 'delete'](id); push();
  }, 4000);
  showSection('claude');
});
app.on('window-all-closed', () => app.quit());
