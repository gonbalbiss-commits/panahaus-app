// PanaHaus para Linux (Electron: trae su propio motor, así funcionan llamadas, cámara y pantalla).
// Seguridad:
// - La ventana SOLO muestra tu PanaHaus; cualquier otro link se abre afuera, en el navegador.
// - La página no tiene acceso a la compu (sin Node, aislada y en sandbox).
// - Micrófono, cámara, pantalla y avisos se permiten solo a tu PanaHaus.
const { app, BrowserWindow, shell, session, desktopCapturer } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

const HOME = 'https://panahaus-production.up.railway.app/';
const HOST = 'panahaus-production.up.railway.app';
const isOurs = u => { try { const x = new URL(u); return x.protocol === 'https:' && x.host === HOST; } catch { return false; } };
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
  win.webContents.on('will-navigate', (e, url) => { if (!isOurs(url)) { e.preventDefault(); openOutside(url); } });
  win.webContents.on('will-redirect', (e, url) => { if (!isOurs(url)) { e.preventDefault(); openOutside(url); } });
  win.webContents.on('will-attach-webview', e => e.preventDefault());

  win.loadURL(HOME);
}

app.whenReady().then(() => {
  createWindow();
  // Busca una versión nueva al abrir: la baja y se reinicia sola.
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', () => autoUpdater.quitAndInstall(true, true));
  autoUpdater.checkForUpdates().catch(() => {});
});
app.on('window-all-closed', () => app.quit());
