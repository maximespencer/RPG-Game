// Exposes a minimal, explicit bridge to the renderer so it can be told the window is
// actually closing (not reloading) and can report back once it's safe to let it happen.
// contextIsolation stays on: the renderer never gets raw ipcRenderer/Node access.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    onBeforeQuit: (callback) => ipcRenderer.on('app:before-quit', callback),
    notifyQuitReady: () => ipcRenderer.send('app:quit-ready'),
});
