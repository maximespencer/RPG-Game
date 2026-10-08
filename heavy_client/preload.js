const { contextBridge, ipcRenderer } = require('electron');

// Never expose Electron's event object (and its sender) to page code. Every subscription is removable.
function listen(channel, callback) {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
}

if (process.argv.includes('--chat-window')) {
    contextBridge.exposeInMainWorld('chatWindowAPI', {
        role: 'detached',
        ready: () => ipcRenderer.send('chat:ready'),
        command: (command) => ipcRenderer.send('chat:command', command),
        onSnapshot: (callback) => listen('chat:snapshot', callback),
        onBeforeClose: (callback) => listen('chat:before-close', callback),
    });
} else {
    contextBridge.exposeInMainWorld('electronAPI', {
        onBeforeQuit: (callback) => listen('app:before-quit', callback),
        notifyQuitReady: () => ipcRenderer.send('app:quit-ready'),
    });
    contextBridge.exposeInMainWorld('chatWindowAPI', {
        role: 'main',
        detach: () => ipcRenderer.invoke('chat:detach'),
        attach: () => ipcRenderer.send('chat:attach'),
        publish: (snapshot) => ipcRenderer.send('chat:publish', snapshot),
        onCommand: (callback) => listen('chat:command', callback),
        onMode: (callback) => listen('chat:mode', callback),
    });
}
