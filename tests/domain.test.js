import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePhone,
  isValidPhone,
  isValidDateOnly,
  isValidTime,
  isAppointmentStatus,
} from '../src/domain.js';

test('normalises Indian ten-digit numbers without changing international numbers', () => {
  assert.equal(normalizePhone('98765 43210'), '919876543210');
  assert.equal(normalizePhone('+1 (415) 555-0132'), '14155550132');
});

test('validates phone numbers and rejects short or malformed values', () => {
  assert.equal(isValidPhone('9876543210'), true);
  assert.equal(isValidPhone('+919876543210'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidPhone('phone-number'), false);
});

test('validates calendar dates including leap years', () => {
  assert.equal(isValidDateOnly('2024-02-29'), true);
  assert.equal(isValidDateOnly('2025-02-29'), false);
  assert.equal(isValidDateOnly('2025-13-01'), false);
  assert.equal(isValidDateOnly('2025-06-12T00:00:00.000Z'), true);
});

test('validates 24-hour appointment times', () => {
  assert.equal(isValidTime('09:30'), true);
  assert.equal(isValidTime('23:59'), true);
  assert.equal(isValidTime('24:00'), false);
  assert.equal(isValidTime('9:30'), false);
  assert.equal(isValidTime(''), true);
});

test('accepts only supported appointment statuses', () => {
  assert.equal(isAppointmentStatus('Confirmed'), true);
  assert.equal(isAppointmentStatus('No show'), true);
  assert.equal(isAppointmentStatus('Delivered'), false);
});
