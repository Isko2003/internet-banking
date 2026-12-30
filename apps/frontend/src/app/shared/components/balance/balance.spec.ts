import { TestBed } from '@angular/core/testing';
import { SettingsService } from '../../../core/services/settings.service';
import { UserSettings } from '../../../core/models/user-settings.model';
import { Balance } from './balance';

describe('Balance', () => {
  async function render(balanceHidden: boolean) {
    TestBed.inject(SettingsService).settings.set({ balanceHidden } as UserSettings);
    const fixture = TestBed.createComponent(Balance);
    fixture.componentRef.setInput('amount', 1234);
    fixture.componentRef.setInput('currency', 'AZN');
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent;
  }

  it('shows the amount', async () => {
    expect(await render(false)).toContain('1,234.00');
  });

  it('hides the amount when balances are hidden', async () => {
    const text = await render(true);

    expect(text).toContain('••••••');
    expect(text).not.toContain('1,234');
  });
});
