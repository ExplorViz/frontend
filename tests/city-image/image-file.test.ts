import { describe, expect, it } from 'vitest';
import { cityImageFileName } from 'explorviz-frontend/src/utils/city-image/image-file';

describe('cityImageFileName', () => {
  const date = new Date(2026, 11, 5, 9, 3, 7);

  it('names the image after the landscape and the local time', () => {
    expect(cityImageFileName('petclinic', date)).toBe('petclinic-2026-12-05_09-03-07.png');
  });

  it('replaces characters file systems reject', () => {
    expect(cityImageFileName('My App: v2/main *new*', date)).toBe('My-App-v2-main-new-2026-12-05_09-03-07.png');
  });

  it('drops accents instead of the letters', () => {
    expect(cityImageFileName('Übersicht Café', date)).toBe('Ubersicht-Cafe-2026-12-05_09-03-07.png');
  });

  it('falls back to "landscape" without a usable name', () => {
    expect(cityImageFileName(undefined, date)).toBe('landscape-2026-12-05_09-03-07.png');
    expect(cityImageFileName('', date)).toBe('landscape-2026-12-05_09-03-07.png');
    expect(cityImageFileName('***', date)).toBe('landscape-2026-12-05_09-03-07.png');
  });
});
