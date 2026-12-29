export const CONTACT_LIMITS = {
  date: 10,
  lieu: 200,
  prenoms: 120,
  email: 254,
  message: 5000,
};

export function validateContactField(field, value) {
  if (typeof value !== 'string' || !value.trim()) {
    return 'Veuillez renseigner ce champ.';
  }
  const text = value.trim();
  if (text.length > CONTACT_LIMITS[field]) {
    return `Ce champ est limité à ${CONTACT_LIMITS[field]} caractères.`;
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text) ||
      (field !== 'message' && /[\r\n]/.test(value))) {
    return 'Ce champ contient des caractères non autorisés.';
  }
  if (field === 'email' && !/^[^\s<>"(),;:\\@]+@[^\s<>"(),;:\\@]+\.[^\s<>"(),;:\\@]+$/.test(text)) {
    return 'Veuillez saisir une adresse e-mail valide.';
  }
  if (field === 'date') {
    const parsed = new Date(`${text}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== text) {
      return 'Veuillez saisir une date valide.';
    }
  }
  return null;
}

export function validateContact(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Le formulaire est invalide.' };
  }
  if (data.website !== undefined && data.website !== '') {
    return { error: 'Le formulaire est invalide.' };
  }
  const values = {};
  for (const field of Object.keys(CONTACT_LIMITS)) {
    const error = validateContactField(field, data[field]);
    if (error) return { error, field };
    values[field] = data[field].trim();
  }
  return { values };
}

export function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
