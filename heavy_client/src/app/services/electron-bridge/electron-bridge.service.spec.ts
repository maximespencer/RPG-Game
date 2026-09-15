import { TestBed } from '@angular/core/testing';
import { ElectronBridgeService } from './electron-bridge.service';

describe('ElectronBridgeService', () => {
  let service: ElectronBridgeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ElectronBridgeService);
    delete window.electronAPI;
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('outside Electron (window.electronAPI absent)', () => {
    it('should not throw when registering a before-quit callback', () => {
      expect(() => service.onBeforeQuit(jasmine.createSpy('callback'))).not.toThrow();
    });

    it('should not throw when notifying quit-ready', () => {
      expect(() => service.notifyQuitReady()).not.toThrow();
    });
  });

  describe('inside Electron (window.electronAPI present)', () => {
    let electronApiSpy: jasmine.SpyObj<Window['electronAPI'] & object>;

    beforeEach(() => {
      electronApiSpy = jasmine.createSpyObj('electronAPI', ['onBeforeQuit', 'notifyQuitReady']);
      window.electronAPI = electronApiSpy;
    });

    it('should forward onBeforeQuit to the bridge', () => {
      const callback = jasmine.createSpy('callback');
      service.onBeforeQuit(callback);
      expect(electronApiSpy.onBeforeQuit).toHaveBeenCalledWith(callback);
    });

    it('should forward notifyQuitReady to the bridge', () => {
      service.notifyQuitReady();
      expect(electronApiSpy.notifyQuitReady).toHaveBeenCalled();
    });
  });
});
