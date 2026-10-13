const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { configureChatWindowPresentation } = require('./chat-window-presentation');

function fakeWindow() {
    const window = new EventEmitter();
    Object.assign(window, {
        webContents: new EventEmitter(),
        fullScreen: false, focused: false, visible: true, minimized: false, destroyed: false,
        isDestroyed: () => window.destroyed,
        isFullScreen: () => window.fullScreen,
        isSimpleFullScreen: () => false,
        isFocused: () => window.focused,
        isVisible: () => window.visible,
        isMinimized: () => window.minimized,
        setAlwaysOnTop: (value) => { window.floating = value; },
        hide: () => { window.visible = false; },
        showInactive: () => { window.visible = true; },
    });
    return window;
}

for (const platform of ['darwin', 'win32']) {
    test(`${platform}: float only while the fullscreen game or chat is focused`, (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const main = fakeWindow();
        const chat = fakeWindow();
        main.focused = true;
        configureChatWindowPresentation(chat, main, platform);
        assert.equal(chat.floating, false);
        main.fullScreen = true;
        main.emit('enter-full-screen');
        assert.equal(chat.floating, true);
        main.focused = false;
        main.emit('blur');
        chat.focused = true;
        chat.emit('focus');
        t.mock.timers.tick(100);
        assert.equal(chat.floating, true);
        assert.equal(chat.visible, true);
        chat.focused = false;
        chat.emit('blur');
        t.mock.timers.tick(100);
        assert.equal(chat.floating, false);
        assert.equal(chat.visible, platform !== 'darwin');
        main.focused = true;
        main.emit('focus');
        assert.equal(chat.floating, true);
        assert.equal(chat.visible, true);
        main.fullScreen = false;
        main.emit('leave-full-screen');
        assert.equal(chat.floating, false);
        chat.emit('closed');
    });

    test(`${platform}: configure a chat detached after the game already entered fullscreen`, () => {
        const main = fakeWindow();
        const chat = fakeWindow();
        main.fullScreen = true;
        main.focused = true;
        configureChatWindowPresentation(chat, main, platform);
        assert.equal(chat.floating, true);
        main.fullScreen = false;
        main.emit('leave-full-screen');
        assert.equal(chat.floating, false);
        chat.emit('closed');
    });
}

test('does not restore a manually minimized chat when the main window gains focus', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const main = fakeWindow();
    const chat = fakeWindow();
    main.fullScreen = true;
    main.focused = true;
    configureChatWindowPresentation(chat, main, 'darwin');
    chat.minimized = true;
    chat.visible = false;
    main.focused = false;
    main.emit('blur');
    t.mock.timers.tick(100);
    main.focused = true;
    main.emit('focus');
    assert.equal(chat.visible, false);
    chat.emit('closed');
});

test('macOS panel hides for other applications outside fullscreen too', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const main = fakeWindow();
    const chat = fakeWindow();
    main.focused = true;
    configureChatWindowPresentation(chat, main, 'darwin');
    main.focused = false;
    main.emit('blur');
    t.mock.timers.tick(100);
    assert.equal(chat.visible, false);
    main.focused = true;
    main.emit('focus');
    assert.equal(chat.visible, true);
    assert.equal(chat.floating, false);
    chat.emit('closed');
});

test('HTML fullscreen and native fullscreen independently keep the chat floating', () => {
    const main = fakeWindow();
    const chat = fakeWindow();
    main.focused = true;
    configureChatWindowPresentation(chat, main, 'win32');
    main.webContents.emit('enter-html-full-screen');
    assert.equal(chat.floating, true);
    main.emit('enter-full-screen');
    main.webContents.emit('leave-html-full-screen');
    assert.equal(chat.floating, true);
    main.emit('leave-full-screen');
    assert.equal(chat.floating, false);
    chat.emit('closed');
});

test('removes main-window listeners and pending timers when chat closes', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const main = fakeWindow();
    const chat = fakeWindow();
    configureChatWindowPresentation(chat, main, 'win32');
    main.emit('blur');
    chat.destroyed = true;
    chat.emit('closed');
    assert.equal(main.listenerCount('focus'), 0);
    assert.equal(main.listenerCount('enter-full-screen'), 0);
    assert.equal(main.webContents.listenerCount('enter-html-full-screen'), 0);
    t.mock.timers.tick(100);
});
