import { CommonModule } from '@angular/common';
import { Component, Input, OnInit } from '@angular/core';
import { AlertType } from '@app/enums/alert/alert-type.enum';

@Component({
  selector: 'app-alert',
  imports: [CommonModule],
  templateUrl: './alert.component.html',
  styleUrls: ['./alert.component.scss'],
})
export class AlertComponent implements OnInit {
  private readonly alertDefaultDuration = 4000;

  @Input() message: string | null = null;
  @Input() type: AlertType = AlertType.Error;
  @Input() autoClose = true;
  @Input() duration = this.alertDefaultDuration;

  ngOnInit() {
    if (this.autoClose && this.message) {
      setTimeout(() => {
        this.message = null;
      }, this.duration);
    }
  }

  onClose() {
    this.message = null;
  }
}
