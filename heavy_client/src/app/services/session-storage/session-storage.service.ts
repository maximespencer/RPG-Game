import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class SessionStorageService {

  saveToStorage<T>(id: string, object:T):void {
      sessionStorage.setItem(id,JSON.stringify(object));
    }
  
    getFromStorage<T>(id: string):T|null{
      try {
        const saved=sessionStorage.getItem(id);
        return saved ? (JSON.parse(saved) as T) : null;
      } catch {
        return null;
      }
    }

    deleteFromStorage(id:string):void{
      sessionStorage.removeItem(id);
    }

    clearStorage():void {
      sessionStorage.clear();
    }
}
