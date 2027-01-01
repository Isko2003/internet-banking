import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from '../header/header';
import { Footer } from '../footer/footer';
import { Sidebar } from '../sidebar/sidebar';
import { Toast } from '../../../shared/components/toast/toast';
import { SettingsService } from '../../../core/services/settings.service';
import { IdleLogoutService } from '../../../core/services/idle-logout.service';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, Header, Sidebar, Footer, Toast],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
  host: { '(document:keydown.escape)': 'closeMenu()' },
})
export class MainLayout {
  private settingsService = inject(SettingsService);

  /** Only matters below the lg breakpoint; on wide screens the sidebar is always visible. */
  menuOpen = signal(false);

  constructor() {
    this.settingsService.loadSettings();
    inject(IdleLogoutService).watch(inject(DestroyRef));
  }

  toggleMenu() {
    this.menuOpen.update((open) => !open);
  }

  closeMenu() {
    this.menuOpen.set(false);
  }
}
