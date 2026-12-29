import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWhatsAppNumber,
  getWhatsAppAlertConfig,
  buildHospitalAlertPayload,
  sendHospitalWhatsAppAlert
} from '../src/whatsapp.js';

const completeConfig = {
  WHATSAPP_ACCESS_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: '123456789012345',
  WHATSAPP_ALERT_TO: '+91 98765 43210',
  WHATSAPP_ALERT_TEMPLATE_NAME: 'saviour_reception_alert',
  WHATSAPP_ALERT_TEMPLATE_LANGUAGE: 'en',
  WHATSAPP_GRAPH_API_VERSION: 'v27.0'
};

test('normalizes international WhatsApp recipient numbers', () => {
  assert.equal(normalizeWhatsAppNumber('+91 98765-43210'), '919876543210');
  assert.equal(normalizeWhatsAppNumber('123'), '');
});

test('requires all WhatsApp alert configuration values', () => {
  const config = getWhatsAppAlertConfig({ WHATSAPP_ACCESS_TOKEN: 'token' });
  assert.equal(config.configured, false);
  assert.ok(config.missingFields.includes('WHATSAPP_PHONE_NUMBER_ID'));
  assert.ok(config.missingFields.includes('WHATSAPP_ALERT_TO'));
});

test('builds a minimal template alert without patient personal information', () => {
  const config = getWhatsAppAlertConfig(completeConfig);
  const payload = buildHospitalAlertPayload(config, {
    event: 'New appointment',
    branch: 'Main Branch'
  });
  assert.equal(payload.to, '919876543210');
  assert.equal(payload.type, 'template');
  assert.deepEqual(payload.template.components[0].parameters.map(x => x.text), ['New appointment', 'Main Branch']);
  assert.equal(JSON.stringify(payload).includes('patientName'), false);
  assert.equal(JSON.stringify(payload).includes('patientPhone'), false);
});

test('sends a configured alert through the Meta messages endpoint', async () => {
  let request;
  const result = await sendHospitalWhatsAppAlert(completeConfig, { event: 'New enquiry', branch: 'Second Branch' }, async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.test-1' }] }) };
  });
  assert.equal(request.url, 'https://graph.facebook.com/v27.0/123456789012345/messages');
  assert.equal(request.options.headers.Authorization, 'Bearer test-token');
  assert.equal(result.accepted, true);
  assert.equal(result.messageId, 'wamid.test-1');
});

test('surfaces Meta API failures without exposing the access token', async () => {
  await assert.rejects(
    sendHospitalWhatsAppAlert(completeConfig, { event: 'Test', branch: 'Main Branch' }, async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: { code: 131000, message: 'Invalid parameter' } })
    })),
    error => error.code === 131000 && !error.message.includes('test-token')
  );
});
