export function normalizePhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return digits;
}

export function isValidPhone(value) {
  const raw = String(value ?? '').replace(/[\s()-]/g, '');
  return /^\+?[0-9]{10,15}$/.test(raw) && normalizePhone(raw).length >= 10 && normalizePhone(raw).length <= 15;
}

export function isValidDateOnly(value) {
  const input = String(value ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return false;
  const [year, month, day] = input.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidTime(value) {
  const input = String(value ?? '').trim();
  if (!input) return true;
  const match = /^(\d{2}):(\d{2})$/.exec(input);
  return Boolean(match && Number(match[1]) <= 23 && Number(match[2]) <= 59);
}

export const APPOINTMENT_STATUSES = Object.freeze(['Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'No show']);
export const isAppointmentStatus = value => APPOINTMENT_STATUSES.includes(String(value ?? ''));
