import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestingDependencies } from '../../../testing/test-providers';

import { TransferToUser } from './transfer-to-user';

describe('TransferToUser', () => {
  let component: TransferToUser;
  let fixture: ComponentFixture<TransferToUser>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransferToUser],
      providers: [provideTestingDependencies()],
    }).compileComponents();

    fixture = TestBed.createComponent(TransferToUser);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('adds the fee on top of the amount and rounds like the server', () => {
    component.transferUserForm.patchValue({ amount: 10.25 });

    expect(component.fee()).toBe(0.21);
    expect(component.totalDebit()).toBe(10.46);
  });

  function submitAndFail(status: number, message: string) {
    component.transferUserForm.patchValue({
      debitAccountId: 1,
      recipientType: 'iban',
      recipientIdentifier: 'AZ00NABZ0000000000000002',
      recipientName: 'Test Recipient',
      amount: 100,
    });
    component.sessionId.set('session-id');
    component.step.set('otp');
    component.otpForm.setValue({ otp: '123456' });

    component.onOtpSubmit();
    http.expectOne((r) => r.url.endsWith('/otp/verify')).flush({ message: 'ok' });
    http
      .expectOne((r) => r.url.endsWith('/userTransfers'))
      .flush({ message }, { status, statusText: 'Error' });
  }

  it('returns to the form with the server message when the transfer is rejected', () => {
    submitAndFail(400, 'Alıcı hesab tapılmadı');

    expect(component.step()).toBe('form');
    expect(component.formError()).toBe('Alıcı hesab tapılmadı');
  });

  it('warns that the result is unknown after a server error', () => {
    submitAndFail(500, 'Daxili server xətası baş verdi');

    expect(component.formError()).toContain('nəticəsi məlum deyil');
  });
});
