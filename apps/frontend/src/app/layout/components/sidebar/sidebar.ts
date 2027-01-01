import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
})
export class Sidebar {
  isOpen = input(false);
  closeMenu = output<void>();

  readonly groups = [
    [
      { path: '/dashboard', label: 'Dashboard' },
      { path: '/accounts', label: 'Accounts' },
      { path: '/cards', label: 'Cards' },
      { path: '/transactions', label: 'Transactions' },
      { path: '/transfers', label: 'Transfers' },
      { path: '/payments', label: 'Payments' },
      { path: '/templates', label: 'Templates' },
      { path: '/analytics', label: 'Analytics' },
    ],
    [
      { path: '/notifications', label: 'Notifications' },
      { path: '/profile', label: 'Profile' },
      { path: '/settings', label: 'Settings' },
    ],
  ];
}
