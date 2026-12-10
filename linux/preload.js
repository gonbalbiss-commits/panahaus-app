// Le avisa a PanaHaus que está dentro de la app de PC (no ofrece descargarla, etc.).
// No le da a la página ningún acceso a la compu.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('__PANAHAUS_DESKTOP', true);
