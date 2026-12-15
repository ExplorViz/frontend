/*
 * The pure parts of saving a screenshot of the city.
 */

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * The file name of a screenshot of a Landscape, such as `petclinic-2026-12-15_14-03-59.png`: the Landscape's
 * name, reduced to characters every file system accepts, and the local time it was taken.
 */
export function cityImageFileName(landscapeName: string | undefined, date: Date): string {
  const name =
    (landscapeName ?? '')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 100) || 'landscape';
  const timestamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return `${name}-${timestamp}.png`;
}
