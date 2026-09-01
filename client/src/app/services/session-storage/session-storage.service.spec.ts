import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from './session-storage.service';

describe('SessionStorageService', () => {
  let service: SessionStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SessionStorageService);
    sessionStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should save and retrieve an object', () => {
    const obj = { id: 1, name: 'Test' };
    service.saveToStorage('testKey', obj);
    const retrieved = service.getFromStorage<{ id: number; name: string }>('testKey');
    expect(retrieved).toEqual(obj);
  });

  it('should return null if key does not exist', () => {
    const result = service.getFromStorage<{ id: number }>('nonExistingKey');
    expect(result).toBeNull();
  });

  it('should delete a stored item', () => {
    service.saveToStorage('testKey', { value: 123 });
    service.deleteFromStorage('testKey');
    const result = service.getFromStorage('testKey');
    expect(result).toBeNull();
  });

  it('should clear all storage', () => {
    service.saveToStorage('key1', { val: 1 });
    service.saveToStorage('key2', { val: 2 });
    service.clearStorage();
    expect(service.getFromStorage('key1')).toBeNull();
    expect(service.getFromStorage('key2')).toBeNull();
  });

  it('should return null if stored data is invalid JSON', () => {
    sessionStorage.setItem('badKey', '{ invalid json }');
    const result = service.getFromStorage('badKey');
    expect(result).toBeNull();
  });
  
});
