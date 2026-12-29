const DEFAULT_GRAPH_API_VERSION = 'v27.0';
const DEFAULT_ALERT_TEMPLATE = 'saviour_reception_alert';

function cleanText(value, maxLength = 80) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function normalizeWhatsAppNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return /^\d{10,15}$/.test(digits) ? digits : '';
}

export function getWhatsAppAlertConfig(source = {}) {
  const phoneNumberId = String(source.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const recipient = normalizeWhatsAppNumber(source.WHATSAPP_ALERT_TO);
  const accessToken = String(source.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const templateName = String(source.WHATSAPP_ALERT_TEMPLATE_NAME || DEFAULT_ALERT_TEMPLATE).trim();
  const languageCode = String(source.WHATSAPP_ALERT_TEMPLATE_LANGUAGE || 'en').trim();
  const graphApiVersion = String(source.WHATSAPP_GRAPH_API_VERSION || DEFAULT_GRAPH_API_VERSION).trim();

  const checks = {
    WHATSAPP_ACCESS_TOKEN: Boolean(accessToken),
    WHATSAPP_PHONE_NUMBER_ID: /^\d{5,30}$/.test(phoneNumberId),
    WHATSAPP_ALERT_TO: Boolean(recipient),
    WHATSAPP_ALERT_TEMPLATE_NAME: /^[a-zA-Z0-9_]{1,512}$/.test(templateName),
    WHATSAPP_GRAPH_API_VERSION: /^v\d+\.\d+$/.test(graphApiVersion)
  };

  return {
    configured: Object.values(checks).every(Boolean),
    missingFields: Object.entries(checks).filter(([, valid]) => !valid).map(([key]) => key),
    phoneNumberId,
    recipient,
    accessToken,
    templateName,
    languageCode,
    graphApiVersion
  };
}

export function buildHospitalAlertPayload(config, { event, branch } = {}) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: config.recipient,
    type: 'template',
    template: {
      name: config.templateName,
      language: { code: config.languageCode },
      components: [{
        type: 'body',
        parameters: [
          { type: 'text', text: cleanText(event || 'A new patient activity', 80) },
          { type: 'text', text: cleanText(branch || 'Hospital reception', 80) }
        ]
      }]
    }
  };
}

export async function sendHospitalWhatsAppAlert(source, details, fetchImpl = fetch) {
  const config = getWhatsAppAlertConfig(source);
  if (!config.configured) {
    const error = new Error(`WhatsApp alerts are not configured: ${config.missingFields.join(', ')}`);
    error.code = 'WHATSAPP_NOT_CONFIGURED';
    throw error;
  }

  const endpoint = `https://graph.facebook.com/${config.graphApiVersion}/${config.phoneNumberId}/messages`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildHospitalAlertPayload(config, details))
  });

  let result = {};
  try { result = await response.json(); } catch { /* Meta may return an empty/non-JSON failure response. */ }
  if (!response.ok) {
    const error = new Error(cleanText(result?.error?.message || `WhatsApp API request failed (${response.status}).`, 240));
    error.code = result?.error?.code || `HTTP_${response.status}`;
    throw error;
  }

  return {
    accepted: true,
    messageId: result?.messages?.[0]?.id || null
  };
}
