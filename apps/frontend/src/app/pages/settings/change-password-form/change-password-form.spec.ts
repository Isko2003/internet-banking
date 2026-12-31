import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ChangePasswordForm } from './change-password-form';

describe('ChangePasswordForm', () => {
  const url = `${environment.apiUrl}/users/me/password`;
  const valid = {
    currentPassword: 'old-password',
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  };

  function setup() {
    TestBed.configureTestingModule({
      imports: [ChangePasswordForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const component = TestBed.createComponent(ChangePasswordForm).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    return { component, http };
  }

  afterEach(() => localStorage.clear());

  it('stores the new tokens and clears the form', () => {
    const { component, http } = setup();
    component.form.setValue(valid);

    component.submit();
    component.submit();

    const request = http.expectOne(url);
    expect(request.request.body).toEqual({
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });
    request.flush({ accessToken: 'a2', refreshToken: 'r2', user: { id: 1 } });
    expect(localStorage.getItem('refresh_token')).toBe('r2');
    expect(component.form.getRawValue().newPassword).toBe('');
  });

  it('does not send mismatched or unchanged passwords', () => {
    const { component, http } = setup();

    component.form.setValue({ ...valid, confirmPassword: 'other-password' });
    expect(component.form.hasError('mismatch')).toBe(true);
    component.submit();

    component.form.setValue({
      currentPassword: 'same-password',
      newPassword: 'same-password',
      confirmPassword: 'same-password',
    });
    expect(component.form.hasError('unchanged')).toBe(true);
    component.submit();

    http.expectNone(url);
  });

  it('shows the server message', () => {
    const { component, http } = setup();
    component.form.setValue(valid);

    component.submit();
    http.expectOne(url).flush({ message: 'Wrong' }, { status: 400, statusText: 'Bad Request' });

    expect(component.errorMessage()).toBe('Wrong');
  });
});
