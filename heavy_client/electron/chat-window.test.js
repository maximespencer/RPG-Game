const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createChatWindowController } = require('./chat-window');
const { pathToFileURL } = require('node:url');

// Same conversion as chat-window.js: on Windows the root path becomes file:///C:/app/index.html.
const INDEX_URL = pathToFileURL('/app/index.html').href;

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
            this.webContents.mainFrame = { url: INDEX_URL };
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
        assert.equal(child.options.maximizable, true);
        assert.equal(child.options.minWidth, 640);
        assert.equal(child.options.minHeight, 560);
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
        f.ipcMain.emit('chat:command', { ...f.event(child), senderFrame: { url: INDEX_URL } }, valid);
        child.webContents.mainFrame.url = 'https://untrusted.example';
        f.ipcMain.emit('chat:command', f.event(child), valid);
        child.webContents.mainFrame.url = INDEX_URL;
        f.ipcMain.emit('chat:command', f.event(child), { ...valid, action: { ...valid.action, text: 'x'.repeat(201) } });
        f.ipcMain.emit('chat:command', f.event(child), { ...valid, action: { ...valid.action, type: 'execute' } });
        assert.equal(f.main.sent.length, 0);
        assert.equal(f.detach(child), false);
        f.ipcMain.emit('chat:command', f.event(child), valid);
        assert.deepEqual(f.main.sent, [['chat:command', valid]]);
    } finally { f.controller.reset(); }
});


test('relays custom channel messages and management while rejecting malformed commands', () => {
    const f = setup();
    try {
        f.detach();
        const child = f.windows[1];
        f.ipcMain.emit('chat:ready', f.event(child));
        f.main.sent = [];
        const actions = [
            { type: 'select', channel: 'user-channel:123', version: 'version' },
            { type: 'draft', channel: 'user-channel:123', version: 'version', text: 'Draft' },
            { type: 'send', channel: 'user-channel:123', version: 'version', text: 'Hello' },
            ...['list', 'create', 'join', 'leave', 'delete'].map((action) => ({ type: 'manage', action, value: 'Friends' })),
        ];
        actions.forEach((action, index) => {
            const command = { clientId: 'view', sequence: index + 1, action };
            f.ipcMain.emit('chat:command', f.event(child), command);
            assert.deepEqual(f.main.sent.at(-1), ['chat:command', command]);
        });
        const invalid = [
            { type: 'manage', action: 'execute', value: 'Friends' },
            { type: 'manage', action: 'create', value: 42 },
            { type: 'manage', action: 'list', value: 'x'.repeat(201) },
            { type: 'send', channel: {}, version: 'version', text: 'Hello' },
            { type: 'select', channel: '', version: 'version' },
        ];
        invalid.forEach((action) => f.ipcMain.emit('chat:command', f.event(child), { clientId: 'view', sequence: 99, action }));
        assert.equal(f.main.sent.length, actions.length);
    } finally { f.controller.reset(); }
});
