import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { SettingsService } from '../../../core/services/settings.service';

/** Shows a money amount, or dots when the user chose to hide balances. */
@Component({
  selector: 'app-balance',
  imports: [CurrencyPipe],
  template: `
    @if (hidden()) {
      <span class="tracking-widest">••••••</span>
    } @else {
      {{ amount() | currency: currency() : 'symbol' : '1.2-2' }}
    }
  `,
})
export class Balance {
  private settings = inject(SettingsService).settings;

  amount = input.required<number>();
  currency = input.required<string>();

  // Unknown settings count as hidden, so a balance never flashes before they load.
  hidden = computed(() => this.settings()?.balanceHidden ?? true);
}
