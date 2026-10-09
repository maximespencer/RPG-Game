// Real Electron + Angular smoke test using an isolated profile and synthetic chat data.
// Run after the development build. No login credentials or backend are used.
/* eslint-disable no-console -- Standalone native test reports its results to the terminal. */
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
const testFullScreen = process.argv.includes('--fullscreen');
let main;
let controller;
let focusProbe;

class HiddenWindow extends BrowserWindow {
    constructor(options) {
        super({ ...options, show: false });
        windows.push(this);
    }
    show() { if (testFullScreen) super.show(); }
    focus() { if (testFullScreen) super.focus(); }
}

async function evaluate(window, code) {
    return window.webContents.executeJavaScript(code);
}
async function until(window, expression) {
    return waitFor(() => evaluate(window, expression), expression);
}
async function waitFor(predicate, label) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        if (await predicate()) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out: ${label}`);
}
async function setFullScreen(value) {
    main.focus();
    await waitFor(() => main.isFocused(), 'game focused before fullscreen transition');
    // Cocoa completes native transitions asynchronously; never toggle from inside a focus/transition callback.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (main.isFullScreen() === value) return;
    const event = value ? 'enter-full-screen' : 'leave-full-screen';
    await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 10000);
        main.once(event, () => { clearTimeout(timeout); resolve(); });
        main.setFullScreen(value);
    });
}

async function checkFullScreenPresentation(child) {
    await waitFor(() => child.isAlwaysOnTop(), 'chat floats above fullscreen game');
    assert.equal(child.isFullScreen(), false);
    assert.equal(child.isFullScreenable(), false);
    assert.equal(child.isMaximized(), false);
    assert.equal(child.isResizable(), true);
    assert.ok(child.getBounds().width < main.getBounds().width);
    if (process.platform === 'darwin') assert.equal(child.isVisibleOnAllWorkspaces(), true);

    // An unrelated native window exercises actual OS focus transfer without operating another app.
    focusProbe = new BrowserWindow({ title: 'Test de changement de fenêtre', width: 400, height: 300, show: false });
    await focusProbe.loadURL('data:text/html,<p>Test de focus Electron</p>');
    focusProbe.show();
    focusProbe.focus();
    await waitFor(() => !child.isAlwaysOnTop(), 'chat stops floating when another window gains focus');
    if (process.platform === 'darwin') await waitFor(() => !child.isVisible(), 'chat hidden on other Space');
    main.focus();
    await waitFor(() => child.isAlwaysOnTop() && child.isVisible(), 'chat returns with the game');
    await setFullScreen(false);
    await waitFor(() => !child.isAlwaysOnTop(), 'normal window after leaving fullscreen');
    focusProbe.focus();
    if (process.platform === 'darwin') await waitFor(() => !child.isVisible(), 'panel hidden outside fullscreen when another window gains focus');
    main.focus();
    await waitFor(() => child.isVisible(), 'panel returns outside fullscreen');
    focusProbe.destroy();
    // Let Mission Control finish returning to the desktop before requesting a new fullscreen Space.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await setFullScreen(true);
    await waitFor(() => child.isAlwaysOnTop(), 'existing detached chat follows fullscreen entry');
    console.log('PASS: compact native fullscreen companion, focus transfer, fullscreen exit and re-entry.');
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
        if (testFullScreen) {
            main.show();
            main.focus();
            await setFullScreen(true);
        }
        await evaluate(main, `
            window.shell = ng.getComponent(document.querySelector('app-chat-shell'));
            window.auth = ng.getComponent(document.querySelector('app-root')).authStateService;
            auth.setCurrentUser({ id: 'smoke-account', username: 'Alice', avatar: 0, isOnline: true, language: 'en', theme: 'light' });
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
        await until(child, `document.querySelector('.window-button').textContent.includes('Reattach') &&
            document.documentElement.dataset.theme === 'light'`);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat input').placeholder`), 'Write a message...');
        // Changing preferences on the owner must preserve channel, both drafts and the existing window.
        await evaluate(main, `auth.setCurrentUser({ ...auth.currentUser$.value, language: 'fr', theme: 'dark' });`);
        await until(child, `document.querySelector('.window-button').textContent.includes('Réintégrer') &&
            document.documentElement.dataset.theme === 'dark'`);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat input').placeholder`), 'Écrire un message...');
        assert.equal(await evaluate(main, `shell.chat.state$.value.general.draft`), 'Brouillon général');
        assert.equal(await evaluate(main, `shell.chat.state$.value.activeChannel`), 'party');
        assert.equal(windows.length, 2);
        console.log('PASS: initial and live language/theme sync, local translation assets, unchanged drafts/channel.');
        if (testFullScreen) await checkFullScreenPresentation(child);
        assert.equal(await evaluate(main, `document.querySelector('.chat-shell') === null`), true);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat input').value`), 'Brouillon partie');
        assert.equal(await evaluate(child, `window.electronAPI === undefined && window.chatWindowAPI.role === 'detached'`), true);
        assert.equal(await evaluate(child, `document.querySelector('.party-chat .tab:disabled').textContent.trim()`), 'Journal');
        fs.writeFileSync(path.join(os.tmpdir(), 'chat-window-smoke.png'), (await child.webContents.capturePage()).toPNG());
        await evaluate(child, `const input = document.querySelector('.party-chat input');
            input.value = 'Dernier caractère'; input.dispatchEvent(new Event('input'));`);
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
        console.log('PASS: native detach, draft flush on close, reopen, single send, context sync, explicit attach, ' +
            'logout, parent close, no detached auth/socket requests.');
    } catch (error) {
        console.error(error);
        exitCode = 1;
    } finally {
        if (focusProbe && !focusProbe.isDestroyed()) focusProbe.destroy();
        controller?.reset();
        for (const window of windows) if (!window.isDestroyed()) window.destroy();
        app.exit(exitCode);
    }
});
