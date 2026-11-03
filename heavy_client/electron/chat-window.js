// Window lifecycle and a narrow, authenticated IPC relay. No Socket.IO or account tokens live here.
const { pathToFileURL } = require('node:url');
const { configureChatWindowPresentation } = require('./chat-window-presentation');

const CLOSE_TIMEOUT_MS = 2000;
const LOAD_TIMEOUT_MS = 15000;
const MAX_TEXT_LENGTH = 200;

function isCommand(value) {
    if (!value || typeof value.clientId !== 'string' || value.clientId.length > 64 ||
        !Number.isSafeInteger(value.sequence) || value.sequence < 1) return false;
    const action = value.action;
    if (!action) return false;
    if (action.type === 'attach') return true;
    if (action.type === 'manage') {
        return ['list', 'create', 'join', 'leave', 'delete'].includes(action.action) &&
            typeof action.value === 'string' && action.value.length <= 200;
    }
    if (!['draft', 'send', 'select'].includes(action.type) ||
        typeof action.channel !== 'string' || action.channel.length === 0 || action.channel.length > 128 ||
        typeof action.version !== 'string' || action.version.length > 64) return false;
    return action.type === 'select' || (typeof action.text === 'string' && action.text.length <= MAX_TEXT_LENGTH);
}

function createChatWindowController({ BrowserWindow, ipcMain, getMainWindow, indexPath, preloadPath }) {
    let chatWindow = null;
    let snapshot = null;
    let closeTimer;
    let loadTimer;
    let ready = false;
    let closing = false;
    let updatePresentation;
    const indexUrl = pathToFileURL(indexPath).href;

    function from(event, window) {
        return window && !window.isDestroyed() && event.sender === window.webContents &&
            event.senderFrame === window.webContents.mainFrame && event.senderFrame.url.split('#')[0] === indexUrl;
    }
    function tellMain(channel, value) {
        const main = getMainWindow();
        if (main && !main.isDestroyed()) main.webContents.send(channel, value);
    }
    function close() {
        chatWindow?.destroy();
    }
    function reset() {
        snapshot = null;
        close();
    }

    ipcMain.on('chat:publish', (event, value) => {
        if (!from(event, getMainWindow())) return;
        snapshot = value;
        if (!snapshot?.state?.username) {
            reset();
            return;
        }
        if (ready && chatWindow) chatWindow.webContents.send('chat:snapshot', snapshot);
    });
    ipcMain.handle('chat:detach', (event) => {
        if (!from(event, getMainWindow()) || !snapshot?.state?.username) return false;
        if (chatWindow) {
            if (chatWindow.isMinimized()) chatWindow.restore();
            chatWindow.focus();
            return true;
        }
        ready = false;
        closing = false;
        const window = new BrowserWindow({
            title: 'Clavardage — INVASION!',
            width: 800,
            height: 720,
            minWidth: 640,
            minHeight: 560,
            fullscreen: false,
            fullscreenable: false,
            maximizable: true,
            resizable: true,
            ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
            show: false,
            autoHideMenuBar: true,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true,
                preload: preloadPath,
                additionalArguments: ['--chat-window'],
                // A separate, in-memory browser session cannot see the account's localStorage/cookies.
                partition: 'chat-window',
            },
        });
        chatWindow = window;
        updatePresentation = configureChatWindowPresentation(window, getMainWindow());
        const closeThisWindow = () => { if (chatWindow === window) close(); };
        window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        window.webContents.on('will-navigate', (navigation) => navigation.preventDefault());
        window.webContents.on('render-process-gone', closeThisWindow);
        window.webContents.on('did-fail-load', closeThisWindow);
        window.on('close', (closeEvent) => {
            // Let the renderer's ordered attach command follow its last keystrokes through the owner.
            closeEvent.preventDefault();
            if (closing) return;
            closing = true;
            window.webContents.send('chat:before-close');
            closeTimer = setTimeout(closeThisWindow, CLOSE_TIMEOUT_MS);
        });
        window.on('closed', () => {
            clearTimeout(closeTimer);
            clearTimeout(loadTimer);
            chatWindow = null;
            updatePresentation = undefined;
            ready = false;
            closing = false;
            tellMain('chat:mode', false);
        });
        // Do not hide the integrated view until Angular has installed the detached view's listeners.
        loadTimer = setTimeout(closeThisWindow, LOAD_TIMEOUT_MS);
        window.loadFile(indexPath).catch(closeThisWindow);
        return true;
    });
    ipcMain.on('chat:ready', (event) => {
        if (!from(event, chatWindow) || !snapshot?.state?.username) return;
        clearTimeout(loadTimer);
        ready = true;
        chatWindow.webContents.send('chat:snapshot', snapshot);
        tellMain('chat:mode', true);
        chatWindow.show();
        updatePresentation();
    });
    ipcMain.on('chat:command', (event, command) => {
        if (!from(event, chatWindow) || !ready || !isCommand(command)) return;
        tellMain('chat:command', command);
    });
    ipcMain.on('chat:attach', (event) => {
        if (from(event, getMainWindow())) close();
    });

    return { close, reset };
}

module.exports = { createChatWindowController };
