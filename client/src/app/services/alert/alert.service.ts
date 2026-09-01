import { Injectable } from '@angular/core';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AlertService {
  private alertMessageSource = new BehaviorSubject<AlertMessage | null>(null);
  private alertTypeSource = new BehaviorSubject<AlertType>(AlertType.Info);

  alertMessage$ = this.alertMessageSource.asObservable();
  alertType$ = this.alertTypeSource.asObservable();

  showAlert(message: AlertMessage, type: AlertType) {
    this.alertMessageSource.next(message);
    this.alertTypeSource.next(type);

    setTimeout(() => this.clearAlert(), TIMEOUT_DURATION);
  }

  clearAlert() {
    this.alertMessageSource.next(null);
  }
}
