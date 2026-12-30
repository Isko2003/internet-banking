import { Component, Input } from '@angular/core';
import { Account } from '../../../core/models/account.model';
import { Balance } from '../balance/balance';

@Component({
  selector: 'app-account-row',
  imports: [Balance],
  templateUrl: './account-row.html',
  styleUrl: './account-row.css',
})
export class AccountRow {
  @Input({ required: true }) account!: Account;
}
