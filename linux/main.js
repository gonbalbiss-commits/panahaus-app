// PanaHaus para Linux (Electron: trae su propio motor, así funcionan llamadas, cámara y pantalla).
// Seguridad:
// - La ventana SOLO muestra tu PanaHaus; cualquier otro link se abre afuera, en el navegador.
// - La página no tiene acceso a la compu (sin Node, aislada y en sandbox).
// - Micrófono, cámara, pantalla y avisos se permiten solo a tu PanaHaus.
const { app, BrowserWindow, shell, session, desktopCapturer, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

const HOME = 'https://panahaus-production.up.railway.app/';
const HOST = 'panahaus-production.up.railway.app';
const isOurs = u => { try { const x = new URL(u); return x.protocol === 'https:' && x.host === HOST; } catch { return false; } };
const isLocal = u => { try { const x = new URL(u); return x.protocol === 'file:' && /\/(start|update)\.html$/.test(x.pathname); } catch { return false; } };
let updating = false;
const openOutside = u => { try { const x = new URL(u); if (x.protocol === 'https:' || x.protocol === 'http:') shell.openExternal(x.href); } catch {} };

// Compartir pantalla en Linux nuevos (Wayland) usa el selector del sistema.
app.commandLine.appendSwitch('enable-features', 'WebRTCPipeWireCapturer');

// Si ya está abierta, no abre otra: trae la ventana al frente.
if (!app.requestSingleInstanceLock()) app.quit();
let win = null;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

// Selector "¿qué querés compartir?" (pantallas y ventanas).
function pickSource(sources) {
  if (sources.length <= 1) return Promise.resolve(sources[0] || null);
  return new Promise(resolve => {
    const list = sources.map(s => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }));
    const p = new BrowserWindow({ parent: win, modal: true, width: 760, height: 520, title: 'Compartir pantalla', autoHideMenuBar: true,
      backgroundColor: '#16112b', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    let done = false;
    const finish = id => { if (done) return; done = true; resolve(sources.find(s => s.id === id) || null); if (!p.isDestroyed()) p.close(); };
    p.on('page-title-updated', (e, t) => { if (t.startsWith('pick:')) finish(t.slice(5)); });
    p.on('closed', () => finish(''));
    p.webContents.on('will-navigate', e => e.preventDefault());
    p.loadFile(path.join(__dirname, 'picker.html'), { hash: 's=' + encodeURIComponent(JSON.stringify(list)) });
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, title: 'PanaHaus',
    backgroundColor: '#16112b', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  win.setMenuBarVisibility(false);

  const ses = win.webContents.session;
  // Permisos (micrófono, cámara, pantalla, avisos, pantalla completa): solo para tu PanaHaus.
  const allowed = new Set(['media', 'display-capture', 'notifications', 'fullscreen', 'clipboard-sanitized-write', 'speaker-selection']);
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(allowed.has(perm) && isOurs(details.requestingUrl || wc.getURL())));
  ses.setPermissionCheckHandler((wc, perm, origin) => allowed.has(perm) && isOurs(origin || (wc && wc.getURL()) || ''));
  // Compartir pantalla: muestra el selector y le pasa a PanaHaus lo elegido.
  ses.setDisplayMediaRequestHandler(async (req, cb) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } });
      const s = await pickSource(sources);
      cb(s ? { video: s } : {});
    } catch { cb({}); }
  });

  // Links: tu PanaHaus adentro; todo lo demás, afuera en el navegador.
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!isOurs(url) && !isLocal(url)) { e.preventDefault(); openOutside(url); } });
  win.webContents.on('will-redirect', (e, url) => { if (!isOurs(url)) { e.preventDefault(); openOutside(url); } });
  win.webContents.on('will-attach-webview', e => e.preventDefault());

  // Si PanaHaus no carga (sin internet o servidor reiniciando), vuelve a la pantalla propia con el minijuego.
  const toStart = () => { if (!win.isDestroyed() && !updating) win.loadFile(path.join(__dirname, 'start.html')); };
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && isOurs(url)) toStart(); });
  win.webContents.on('did-navigate', (e, url, status) => { if (isOurs(url) && status >= 500) toStart(); });

  // Abre primero la pantalla propia: se fija si PanaHaus responde y recién ahí entra.
  win.loadFile(path.join(__dirname, 'start.html'));
}

// La página puede preguntar qué versión de la app es (se muestra en el menú de tu perfil).
ipcMain.on('ph-version', e => { e.returnValue = app.getVersion(); });

// Registro de las actualizaciones (para saber qué pasó si algo falla): ~/.config/PanaHaus/actualizacion.log
function log(msg) {
  try {
    const f = path.join(app.getPath('userData'), 'actualizacion.log');
    if (fs.existsSync(f) && fs.statSync(f).size > 200000) fs.renameSync(f, f + '.old');
    fs.appendFileSync(f, `${new Date().toISOString()} v${app.getVersion()} ${msg}\n`);
  } catch {}
}

app.whenReady().then(() => {
  createWindow();
  log('abrió (AppImage: ' + (process.env.APPIMAGE || 'no') + ')');
  // Busca una versión nueva al abrir: la baja mostrando la casita, cierra la app y la reabre ya actualizada.
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  const say = code => { if (win && !win.isDestroyed()) win.webContents.executeJavaScript('try{' + code + '}catch(e){}').catch(() => {}); };
  autoUpdater.on('checking-for-update', () => log('buscando actualización'));
  autoUpdater.on('update-not-available', i => log('no hay versión nueva (última: ' + (i && i.version) + ')'));
  autoUpdater.on('update-available', info => {
    log('hay versión nueva: ' + info.version);
    updating = true;
    win.loadFile(path.join(__dirname, 'update.html')).then(() => say('setVersion(' + JSON.stringify(String(info.version)) + ')')).catch(() => {});
  });
  autoUpdater.on('download-progress', p => say('setProgress(' + Math.min(95, Math.round(p.percent || 0)) + ')'));
  autoUpdater.on('update-downloaded', info => {
    log('descargada ' + (info && info.version) + ', instalando');
    say("setProgress(100); setStep('¡Listo! Reabriendo PanaHaus…')");
    setTimeout(() => {
      // Igual que en Windows: soltar el "ya está abierta" antes de reabrir, así la versión nueva no se cierra al arrancar.
      try { app.releaseSingleInstanceLock(); } catch {}
      autoUpdater.quitAndInstall(true, true);
    }, 2200);
  });
  autoUpdater.on('error', err => {
    log('error: ' + (err && (err.stack || err.message) || err));
    if (updating) { updating = false; win.loadFile(path.join(__dirname, 'start.html')); }
  });
  autoUpdater.checkForUpdates().catch(err => log('no se pudo buscar: ' + (err && err.message)));
});
app.on('window-all-closed', () => app.quit());