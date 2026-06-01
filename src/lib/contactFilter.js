const PHONE_REGEX = /(\+?\d{1,4}[\s-]?)?(\d{2,5}[\s-]?){2,}\d{2,4}/g;
const EMAIL_REGEX = /[\w.-]+@[\w.-]+\.\w{2,}/gi;
const APP_LINKS = /wa\.me\/|whatsapp\.com\/|t\.me\/|telegram\./gi;
const SOCIAL_HANDLE = /(?:^|\s)@[\w.]{3,}(?:\s|$)/g;

export function detectContactInfo(text) {
  const threats = [];
  if (EMAIL_REGEX.test(text)) threats.push('email');
  if (APP_LINKS.test(text)) threats.push('enlace a WhatsApp/Telegram');
  if (SOCIAL_HANDLE.test(text)) threats.push('usuario de red social');
  const phones = text.match(PHONE_REGEX) || [];
  if (phones.some(p => p.replace(/\D/g, '').length >= 7)) threats.push('teléfono');
  return threats;
}
