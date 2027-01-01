import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestingDependencies } from '../../../../testing/test-providers';

import { MainLayout } from './main-layout';

describe('MainLayout', () => {
  let fixture: ComponentFixture<MainLayout>;
  let element: HTMLElement;

  const menuButton = () => element.querySelector<HTMLButtonElement>('[aria-label="Open menu"]')!;
  const backdrop = () => element.querySelector<HTMLElement>('[data-testid="menu-backdrop"]');

  async function openMenu() {
    menuButton().click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MainLayout],
      providers: [provideTestingDependencies()],
    }).compileComponents();

    fixture = TestBed.createComponent(MainLayout);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('keeps the mobile menu closed at first', () => {
    expect(backdrop()).toBeNull();
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the menu from the header button', async () => {
    await openMenu();

    expect(backdrop()).not.toBeNull();
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
  });

  it('closes the menu when the backdrop is clicked', async () => {
    await openMenu();
    backdrop()!.click();
    await fixture.whenStable();

    expect(backdrop()).toBeNull();
  });

  it('closes the menu on Escape', async () => {
    await openMenu();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(backdrop()).toBeNull();
  });

  it('closes the menu from its close button', async () => {
    await openMenu();
    element.querySelector<HTMLButtonElement>('[aria-label="Close menu"]')!.click();
    await fixture.whenStable();

    expect(backdrop()).toBeNull();
  });
});
