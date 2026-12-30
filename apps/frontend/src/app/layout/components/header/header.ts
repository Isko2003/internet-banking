import { Component, computed, EventEmitter, inject, Output } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { Router } from '@angular/router';
import { NotificationService } from '../../../core/services/notification.service';
import { SettingsService } from '../../../core/services/settings.service';

@Component({
  selector: 'app-header',
  imports: [],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  @Output() menuToggle = new EventEmitter<void>();
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private settings = inject(SettingsService).settings;

  currentUser = this.authService.currentUser;
  unreadCount = this.notificationService.unreadCount;

  showBadge = computed(
    () => this.unreadCount() > 0 && (this.settings()?.notificationsEnabled ?? true),
  );

  displayName = computed(() => {
    const user = this.currentUser();
    return user ? `${user.firstName} ${user.lastName}` : 'User';
  });

  onMenuClick() {
    this.menuToggle.emit();
  }

  onLogout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  constructor() {
    this.notificationService.loadNotifications();
  }
}
