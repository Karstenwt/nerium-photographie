import { createHash } from 'node:crypto';
import { escapeHtml, validateContact } from './contact-validation.mjs';

const MAX_BODY_BYTES = 24 * 1024;
const WINDOW_MS = 15 * 60 * 1000;

// Limits apply to this server instance. Multi-instance hosting needs a shared store.
export function createContactLimiter(now = Date.now) {
  const attempts = new Map();
  let total = 0;
  let resetAt = 0;
  return email => {
    const time = now();
    if (time >= resetAt) {
      attempts.clear();
      total = 0;
      resetAt = time + WINDOW_MS;
    }
    const key = createHash('sha256').update(email.toLowerCase()).digest('hex');
    const count = attempts.get(key) || 0;
    if (total >= 20 || count >= 3) {
      return Math.max(1, Math.ceil((resetAt - time) / 1000));
    }
    attempts.set(key, count + 1);
    total += 1;
    return 0;
  };
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    throw new RangeError('Body too large');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Empty body');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError('Body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', ...headers },
});

async function sendWithResend(email) {
  const { Resend } = await import('resend');
  return new Resend(process.env.RESEND_API_KEY).emails.send(email);
}

export function createContactHandler({
  sendEmail = sendWithResend,
  limit = createContactLimiter(),
  getConfig = () => ({
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.CONTACT_FROM_EMAIL || 'Nerium Photographie <onboarding@resend.dev>',
    to: process.env.CONTACT_TO_EMAIL || 'karsten.walraet@gmail.com',
  }),
} = {}) {
  return async function POST(request) {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ success: false, error: 'Le formulaire doit être envoyé au format JSON.' }, 415);
    }
    let input;
    try {
      input = await readBody(request);
    } catch (error) {
      const tooLarge = error instanceof RangeError;
      return json({ success: false, error: tooLarge ? 'Le formulaire est trop volumineux.' : 'Le formulaire est illisible.' }, tooLarge ? 413 : 400);
    }
    const { values, error, field } = validateContact(input);
    if (error) return json({ success: false, error, field }, 400);

    const retryAfter = limit(values.email);
    if (retryAfter) {
      return json({ success: false, error: 'Trop de demandes. Veuillez réessayer dans quelques minutes.' }, 429, { 'Retry-After': String(retryAfter) });
    }
    const config = getConfig();
    if (!config.apiKey?.trim()) {
      console.error('Contact: configuration e-mail manquante.');
      return json({ success: false, error: 'Le service de contact est temporairement indisponible.' }, 503);
    }

    const { date, lieu, prenoms, email, message } = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, escapeHtml(value)])
    );
    try {
      const notification = await sendEmail({
        from: config.from,
        to: [config.to],
        replyTo: values.email,
        subject: `Nouvelle demande — ${values.prenoms} — ${values.date} à ${values.lieu}`,
      html: `
        <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; padding: 32px 24px;">
          <h2 style="font-weight: 300;">Nouvelle demande de contact</h2>
          <p><strong>Prénoms :</strong> ${prenoms}</p>
          <p><strong>Date :</strong> ${date}</p>
          <p><strong>Lieu :</strong> ${lieu}</p>
          <p><strong>Email :</strong> <a href="mailto:${email}">${email}</a></p>
          <hr/>
          <p><strong>Message :</strong><br/>${message}</p>
        </div>
      `,
      });
      if (notification?.error || !notification?.data?.id) {
        console.error('Contact: notification refusée par le service e-mail.');
        return json({ success: false, error: 'Votre demande n’a pas pu être transmise. Veuillez réessayer plus tard.' }, 502);
      }
    } catch {
      console.error('Contact: échec de la notification.');
      return json({ success: false, error: 'Votre demande n’a pas pu être transmise. Veuillez réessayer plus tard.' }, 502);
    }

    let confirmationSent = false;
    try {
      const confirmation = await sendEmail({
        from: config.from,
        to: [values.email],
        subject: `Merci ${values.prenoms} — Votre demande pour le ${values.date}`,
      html: `
        <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #1a1208; padding: 40px 24px;">
          <h1 style="font-size: 28px; font-weight: 300; margin-bottom: 8px;">Merci ${escapeHtml(values.prenoms.split('&')[0].trim())}</h1>
          <p style="color: #c9a057; font-size: 13px; letter-spacing: 0.2em; text-transform: uppercase; margin-bottom: 32px;">
            Nerium Photographie
          </p>
          <p style="font-size: 17px; line-height: 1.8; color: #4a3e2c;">
            Votre message a bien été reçu. Je reviendrai vers vous très prochainement
            pour vous partager mes disponibilités.
          </p>
          <div style="border-left: 2px solid #c9a057; padding: 20px 24px; margin: 32px 0; background: #f9f5ee;">
            <p style="margin: 0 0 8px; font-size: 14px;"><strong>Date :</strong> ${date}</p>
            <p style="margin: 0 0 8px; font-size: 14px;"><strong>Lieu :</strong> ${lieu}</p>
            <p style="margin: 0;     font-size: 14px;"><strong>Prénoms :</strong> ${prenoms}</p>
          </div>
          <p style="font-size: 15px; line-height: 1.8; color: #4a3e2c; font-style: italic;">
            "${message}"
          </p>
          <hr style="border: none; border-top: 1px solid #e8d8c0; margin: 32px 0;"/>
          <p style="font-size: 13px; color: #9a8a7a;">
            Karsten · Nerium Photographie · Deux-Sèvres (79) · France & International
          </p>
        </div>
      `,
      });
      confirmationSent = !confirmation?.error && Boolean(confirmation?.data?.id);
      if (!confirmationSent) console.error('Contact: confirmation refusée par le service e-mail.');
    } catch {
      console.error('Contact: échec de la confirmation.');
    }
    return json({ success: true, confirmationSent });
  };
}
