import { TestBed } from '@angular/core/testing';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { skip } from 'rxjs/operators';
import { AlertService } from './alert.service';

describe('AlertService', () => {
  let service: AlertService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AlertService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should emit message and type when showAlert is called', (done) => {
    service.alertMessage$.pipe(skip(1)).subscribe((msg) => {
      if (msg === AlertMessage.MapDeletedSuccess) {
        expect(msg).toBe(AlertMessage.MapDeletedSuccess);
        done();
      }
    });

    service.alertType$.pipe(skip(1)).subscribe((type) => {
      if (type === AlertType.Success) {
        expect(type).toBe(AlertType.Success);
      }
    });

    service.showAlert(AlertMessage.MapDeletedSuccess, AlertType.Success);
  });

  it('should clear alert message when clearAlert is called', (done) => {
    service.alertMessage$.pipe(skip(1)).subscribe((msg) => {
      expect(msg).toBeNull();
      done();
    });

    service.clearAlert();
  });
});
