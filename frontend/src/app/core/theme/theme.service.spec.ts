import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('parte da "system" e non imposta data-theme', () => {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();

    expect(service.preference()).toBe('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('applica la scelta alla radice e la salva', () => {
    const service = TestBed.inject(ThemeService);

    service.setPreference('dark');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('planty-chef.theme')).toBe('dark');
  });

  it('rilegge la scelta salvata e ignora valori sconosciuti', () => {
    localStorage.setItem('planty-chef.theme', 'earth');
    expect(TestBed.inject(ThemeService).preference()).toBe('earth');

    TestBed.resetTestingModule();
    localStorage.setItem('planty-chef.theme', 'viola');
    expect(TestBed.inject(ThemeService).preference()).toBe('system');
  });
});
