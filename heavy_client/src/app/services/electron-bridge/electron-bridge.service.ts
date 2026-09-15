import { Injectable } from '@angular/core';

interface ElectronApi {
  onBeforeQuit(callback: () => void): void;
  notifyQuitReady(): void;
}

declare global {
  interface Window {
    electronAPI?: ElectronApi;
  }
}

// Thin wrapper around the optional window.electronAPI bridge exposed by preload.js.
// Absent entirely outside the packaged Electron app (e.g. `ng serve`, unit tests), so
// every method here is a safe no-op in that context instead of throwing.
@Injectable({
  providedIn: 'root',
})
export class ElectronBridgeService {
  onBeforeQuit(callback: () => void): void {
    window.electronAPI?.onBeforeQuit(callback);
  }

  notifyQuitReady(): void {
    window.electronAPI?.notifyQuitReady();
  }
}
