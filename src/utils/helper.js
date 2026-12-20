/**
 * Global helper utilities for consistent date & timestamp formatting across
 * UI components, generated PDFs, and CSV exports.
 */

/**
 * Formats a date value as "20 Dec, 2026".
 * @param {string | number | Date | null | undefined} value
 * @returns {string}
 */
export function formatDateDDMMYYYY(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date
    .toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .replace(/^(\d{2} [A-Za-z]+) (\d{4})$/, '$1, $2');
}

/**
 * Formats a date value as "20 Dec, 2026" for generated PDFs.
 * @param {string | number | Date | null | undefined} value
 * @returns {string}
 */
export function formatDatePdf(value) {
  return formatDateDDMMYYYY(value);
}

/**
 * Formats a timestamp as "20 Dec, 2026, hh:mm:ss pm IST" for CSV exports.
 * @param {string | number | Date | null | undefined} value
 * @returns {string}
 */
export function formatDateTimeIST(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date
    .toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .replace(/^(\d{2} [A-Za-z]+) (\d{4})$/, '$1, $2');
  const timePart = date.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart} IST`;
}
