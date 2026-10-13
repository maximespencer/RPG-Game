// Native presentation only: no session, chat state or IPC concerns.
const FOCUS_SETTLE_MS = 100;

function configureChatWindowPresentation(window, mainWindow, platform = process.platform) {
    let focusTimer;
    let disposed = false;
    let floating;
    let hiddenForOtherApp = false;
    let nativeFullScreen = mainWindow.isFullScreen();
    let htmlFullScreen = false;
    const listeners = [];

    function listen(target, event, callback) {
        target.on(event, callback);
        listeners.push(() => target.removeListener(event, callback));
    }

    function updateMacVisibility(active) {
        if (platform !== 'darwin') return;
        // Electron's macOS panel always joins all Spaces, even outside fullscreen.
        // Hide it when neither game nor chat is active so it never follows another app.
        // A panel needs no setVisibleOnAllWorkspaces/process-type transform (Dock stays intact).
        // Never unminimize a window the user minimized themselves.
        if (!active && window.isVisible() && !window.isMinimized()) {
            hiddenForOtherApp = true;
            window.hide();
        } else if (hiddenForOtherApp && active && !window.isMinimized()) {
            hiddenForOtherApp = false;
            window.showInactive();
        }
    }

    function update() {
        clearTimeout(focusTimer);
        if (disposed || window.isDestroyed() || mainWindow.isDestroyed()) return;
        const fullScreen = nativeFullScreen || htmlFullScreen ||
            (platform === 'darwin' && mainWindow.isSimpleFullScreen());
        const active = mainWindow.isFocused() || window.isFocused();
        const shouldFloat = fullScreen && active;
        if (floating !== shouldFloat) {
            floating = shouldFloat;
            window.setAlwaysOnTop(shouldFloat, 'floating');
        }
        updateMacVisibility(active);
    }

    function afterBlur() {
        clearTimeout(focusTimer);
        // Native focus moves through a brief "neither window" state between game and chat.
        focusTimer = setTimeout(update, FOCUS_SETTLE_MS);
    }

    for (const target of [mainWindow, window]) {
        listen(target, 'focus', update);
        listen(target, 'blur', afterBlur);
        listen(target, 'restore', update);
    }
    listen(mainWindow, 'enter-full-screen', () => { nativeFullScreen = true; update(); });
    listen(mainWindow, 'leave-full-screen', () => { nativeFullScreen = false; update(); });
    listen(mainWindow.webContents, 'enter-html-full-screen', () => { htmlFullScreen = true; update(); });
    listen(mainWindow.webContents, 'leave-html-full-screen', () => { htmlFullScreen = false; update(); });
    window.once('closed', () => {
        disposed = true;
        clearTimeout(focusTimer);
        listeners.forEach((remove) => remove());
    });
    update();
    return update;
}

module.exports = { configureChatWindowPresentation };
