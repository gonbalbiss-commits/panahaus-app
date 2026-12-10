// Le avisa a PanaHaus que está dentro de la app de PC (y qué versión es).
// No le da a la página ningún acceso a la compu.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('__PANAHAUS_DESKTOP', true);
let ver = '';
try { ver = ipcRenderer.sendSync('ph-version'); } catch {}
contextBridge.exposeInMainWorld('__PANAHAUS_VERSION', ver);
