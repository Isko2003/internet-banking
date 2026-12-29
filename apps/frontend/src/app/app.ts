import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DEMO_OTP_CODE } from './core/interceptors/demo-otp-interceptor';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly demoCode = inject(DEMO_OTP_CODE);
}
