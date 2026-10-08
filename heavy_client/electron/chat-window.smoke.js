// Real Electron + Angular smoke test using an isolated profile and synthetic chat data.
// Run after the development build. No login credentials or backend are used.
const { app, BrowserWindow, ipcMain, session } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createChatWindowController } = require('./chat-window');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-window-smoke-'));
app.setPath('userData', profile);
const indexPath = path.join(__dirname, '..', 'dist', 'client', 'index.html');
const preloadPath = path.join(__dirname, '..', 'preload.js');
const windows = [];
let main;
let controller;

class HiddenWindow extends BrowserWindow {
    constructor(options) {
        super({ ...options, show: false });
        windows.push(this);
    }
    show() { /* Native rendering is exercised without stealing the user's focus. */ }
    focus() { /* No focus change during an automated test. */ }
}

async function evaluate(window, code) {
    return window.webContents.executeJavaScript(code);
}
async function until(window, expression) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        if (await evaluate(window, expression)) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out: ${expression}`);
}
function blockNetwork(browserSession, requests) {
    browserSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, callback) => {
        requests.push(details.url);
        callback({ cancel: true });
    });
}

app.whenReady().then(async () => {
    let exitCode = 0;
    try {
        const detachedRequests = [];
        blockNetwork(session.defaultSession, []);
        blockNetwork(session.fromPartition('chat-window'), detachedRequests);
        main = new HiddenWindow({ webPreferences: { preload: preloadPath, nodeIntegration: false, contextIsolation: true } });
        controller = createChatWindowController({ BrowserWindow: HiddenWindow, ipcMain, getMainWindow: () => main, indexPath, preloadPath });
        main.on('closed', () => controller.reset());
        await main.loadFile(indexPath);
        await until(main, `!!document.querySelector('app-chat-shell') && !!window.ng`);
        await evaluate(main, `
            window.shell = ng.getComponent(document.querySelector('app-chat-shell'));
            window.sentMessages = [];
            shell.chat.socket.sendMessage = (room, message) => sentMessages.push({ room, message });
            const state = shell.chat.state$.value;
            shell.chat.state$.next({ ...state, username: 'Alice', playerName: 'Pilote', generalJoined: true,
                partyRoomId: 'ROOM1', activeChannel: 'party',
                general: { ...state.general, draft: 'Brouillon général', messages: [{ sender: 'Bob', content: 'Bonjour', time: '12:00:00' }] },
                party: { ...state.party, draft: 'Brouillon partie' } });
            shell.window.detach();
        `);
        await until(main, 'shell.window.detached$.value === true');
        const child = windows[1];
        await until(child, `!!document.querySelector('.party-chat input')`);
        assert.equal(await evaluate(main, `document.querySelector('.chat-shell') === null`), true);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat input').value`), 'Brouillon partie');
        assert.equal(await evaluate(child, `window.electronAPI === undefined && window.chatWindowAPI.role === 'detached'`), true);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat .tab:disabled').textContent.trim()`), 'Journal');
        fs.writeFileSync(path.join(os.tmpdir(), 'chat-window-smoke.png'), (await child.webContents.capturePage()).toPNG());
        await evaluate(child, `const input = document.querySelector('.party-chat input'); input.value = 'Dernier caractère'; input.dispatchEvent(new Event('input'));`);
        child.close();
        await until(main, 'shell.window.detached$.value === false');
        assert.equal(await evaluate(main, 'shell.chat.state$.value.party.draft'), 'Dernier caractère');
        await until(main, `!!document.querySelector('.chat-drawer.open')`);
        await evaluate(main, 'shell.window.detach()');
        await until(main, 'shell.window.detached$.value === true');
        const second = windows[2];
        await until(second, `!!document.querySelector('.party-chat input')`);
        await evaluate(second, `document.querySelector('.party-chat .send-button').click()`);
        await until(main, 'sentMessages.length === 1');
        assert.equal(await evaluate(main, 'sentMessages[0].message.content'), 'Dernier caractère');
        await until(second, `document.querySelector('.party-chat input').value === ''`);
        await evaluate(main, `shell.chat.state$.next({ ...shell.chat.state$.value, partyRoomId: null, activeChannel: 'general' });`);
        await until(second, `document.querySelector('.party-tab') === null`);
        assert.equal(await evaluate(second, `document.querySelector('.general-chat input').value`), 'Brouillon général');
        await evaluate(second, `document.querySelector('.window-button').click()`);
        await until(main, 'shell.window.detached$.value === false');
        await evaluate(main, 'shell.window.detach()');
        await until(main, 'shell.window.detached$.value === true');
        const third = windows[3];
        await evaluate(main, `shell.chat.state$.next({ ...shell.chat.state$.value, username: null });`);
        await until(main, 'shell.window.detached$.value === false');
        assert.equal(third.isDestroyed(), true);
        await evaluate(main, `shell.chat.state$.next({ ...shell.chat.state$.value, username: 'Bob' }); shell.window.detach();`);
        await until(main, 'shell.window.detached$.value === true');
        const fourth = windows[4];
        main.destroy();
        assert.equal(fourth.isDestroyed(), true);
        assert.equal(detachedRequests.some((url) => /socket\.io|supabase/.test(url)), false);
        console.log('PASS: native detach, draft flush on close, reopen, single send, context sync, explicit attach, logout, parent close, no detached auth/socket requests.');
    } catch (error) {
        console.error(error);
        exitCode = 1;
    } finally {
        controller?.reset();
        for (const window of windows) if (!window.isDestroyed()) window.destroy();
        app.exit(exitCode);
    }
});
