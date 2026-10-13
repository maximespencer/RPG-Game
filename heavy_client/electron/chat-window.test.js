const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createChatWindowController } = require('./chat-window');

function setup() {
    const handlers = new Map();
    const ipcMain = new EventEmitter();
    ipcMain.handle = (name, callback) => handlers.set(name, callback);
    const windows = [];
    class FakeWindow extends EventEmitter {
        constructor(options) {
            super();
            this.options = options;
            this.destroyed = false;
            this.sent = [];
            this.webContents = new EventEmitter();
            this.webContents.mainFrame = { url: 'file:///app/index.html' };
            this.webContents.send = (name, value) => this.sent.push([name, value]);
            this.webContents.setWindowOpenHandler = (handler) => { this.openHandler = handler; };
            windows.push(this);
        }
        loadFile() { return Promise.resolve(); }
        isDestroyed() { return this.destroyed; }
        isMinimized() { return false; }
        isFullScreen() { return false; }
        isSimpleFullScreen() { return false; }
        isFocused() { return !!this.focused; }
        isVisible() { return !!this.shown; }
        setAlwaysOnTop(value) { this.floating = value; }
        focus() { this.focused = true; }
        show() { this.shown = true; }
        hide() { this.shown = false; }
        showInactive() { this.shown = true; }
        destroy() { if (!this.destroyed) { this.destroyed = true; this.emit('closed'); } }
    }
    const main = new FakeWindow();
    const controller = createChatWindowController({ BrowserWindow: FakeWindow, ipcMain, getMainWindow: () => main,
        indexPath: '/app/index.html', preloadPath: '/app/preload.js' });
    const event = (window) => ({ sender: window.webContents, senderFrame: window.webContents.mainFrame });
    const publish = (username = 'Alice') => ipcMain.emit('chat:publish', event(main), { state: { username } });
    const detach = (sender = main) => handlers.get('chat:detach')(event(sender));
    publish();
    return { main, controller, event, publish, detach, windows, ipcMain };
}

test('only one independent, isolated window opens; the drawer hides after renderer ready', () => {
    const f = setup();
    try {
        assert.equal(f.detach(), true);
        const child = f.windows[1];
        f.detach();
        assert.equal(f.windows.length, 2);
        assert.equal(child.focused, true);
        assert.equal(child.options.webPreferences.nodeIntegration, false);
        assert.equal(child.options.webPreferences.contextIsolation, true);
        assert.equal(child.options.webPreferences.sandbox, true);
        assert.equal(child.options.webPreferences.partition, 'chat-window');
        assert.equal(child.options.fullscreen, false);
        assert.equal(child.options.fullscreenable, false);
        assert.equal(child.options.maximizable, false);
        assert.equal(child.options.resizable, true);
        assert.equal(child.options.type, process.platform === 'darwin' ? 'panel' : undefined);
        assert.deepEqual(child.openHandler(), { action: 'deny' });
        assert.equal(f.main.sent.length, 0);
        f.ipcMain.emit('chat:ready', f.event(child));
        assert.equal(child.shown, true);
        assert.deepEqual(f.main.sent.at(-1), ['chat:mode', true]);
    } finally { f.controller.reset(); }
});

test('native close waits for the ordered attach command; only owner can actually attach', () => {
    const f = setup();
    try {
        f.detach();
        const child = f.windows[1];
        f.ipcMain.emit('chat:ready', f.event(child));
        let prevented = false;
        child.emit('close', { preventDefault() { prevented = true; } });
        assert.equal(prevented, true);
        assert.equal(child.destroyed, false);
        assert.deepEqual(child.sent.at(-1), ['chat:before-close', undefined]);
        f.ipcMain.emit('chat:attach', f.event(child));
        assert.equal(child.destroyed, false);
        const command = { clientId: 'view', sequence: 1, action: { type: 'attach' } };
        f.ipcMain.emit('chat:command', f.event(child), command);
        assert.deepEqual(f.main.sent.at(-1), ['chat:command', command]);
        f.ipcMain.emit('chat:attach', f.event(f.main));
        assert.equal(child.destroyed, true);
        assert.deepEqual(f.main.sent.at(-1), ['chat:mode', false]);
        f.detach();
        assert.equal(f.windows.length, 3);
    } finally { f.controller.reset(); }
});

test('logout and parent teardown close the child and discard account snapshots', () => {
    const f = setup();
    f.detach();
    const first = f.windows[1];
    f.publish(null);
    assert.equal(first.destroyed, true);
    assert.equal(f.detach(), false);
    f.publish('Bob');
    f.detach();
    const second = f.windows[2];
    f.controller.reset();
    assert.equal(second.destroyed, true);
    assert.equal(f.detach(), false);
});

test('failed loading or crashed chat renderer restores integrated mode', () => {
    const f = setup();
    f.detach();
    f.windows[1].webContents.emit('did-fail-load');
    assert.deepEqual(f.main.sent.at(-1), ['chat:mode', false]);
    f.detach();
    f.windows[2].webContents.emit('render-process-gone');
    assert.deepEqual(f.main.sent.at(-1), ['chat:mode', false]);
    f.controller.reset();
});

test('rejects foreign senders, subframes, bad URLs and malformed commands', () => {
    const f = setup();
    try {
        f.detach();
        const child = f.windows[1];
        f.ipcMain.emit('chat:ready', f.event(child));
        f.main.sent = [];
        const valid = { clientId: 'view', sequence: 1, action: { type: 'draft', channel: 'general', version: 'version', text: 'Bonjour' } };
        f.ipcMain.emit('chat:command', f.event(f.main), valid);
        f.ipcMain.emit('chat:command', { ...f.event(child), senderFrame: { url: 'file:///app/index.html' } }, valid);
        child.webContents.mainFrame.url = 'https://untrusted.example';
        f.ipcMain.emit('chat:command', f.event(child), valid);
        child.webContents.mainFrame.url = 'file:///app/index.html';
        f.ipcMain.emit('chat:command', f.event(child), { ...valid, action: { ...valid.action, text: 'x'.repeat(201) } });
        f.ipcMain.emit('chat:command', f.event(child), { ...valid, action: { ...valid.action, type: 'execute' } });
        assert.equal(f.main.sent.length, 0);
        assert.equal(f.detach(child), false);
        f.ipcMain.emit('chat:command', f.event(child), valid);
        assert.deepEqual(f.main.sent, [['chat:command', valid]]);
    } finally { f.controller.reset(); }
});
