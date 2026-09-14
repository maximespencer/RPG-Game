import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';

@Component({
  selector: 'app-welcome-page',
  templateUrl: './welcome-page.component.html',
  styleUrls: ['./welcome-page.component.scss'],
  imports: [AlertModalComponent],
})
export class WelcomePageComponent {
  readonly title: string = 'INVASION';
  protected readonly alertType = AlertType;

  toastMessage: string | null;

  constructor(private readonly router: Router) {
    const navigationState = this.router.getCurrentNavigation()?.extras.state as { toast?: string } | undefined;
    this.toastMessage = navigationState?.toast ?? null;
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  goToSignup(): void {
    this.router.navigate(['/signup']);
  }
}
