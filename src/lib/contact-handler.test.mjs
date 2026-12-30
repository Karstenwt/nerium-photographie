import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactHandler, createContactLimiter } from './contact-handler.mjs';

const valid = {
  date: '2027-06-19', lieu: 'Niort', prenoms: 'Marie & Antoine',
  email: 'marie@example.com', message: 'Bonjour, êtes-vous disponible pour notre mariage ?',
};
const config = () => ({ apiKey: 'test-key', from: 'photo@example.com', to: 'owner@example.com' });
const request = (data = valid, headers = {}) => new Request('http://localhost/api/contact', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof data === 'string' ? data : JSON.stringify(data),
});

function setup(sendEmail = async () => ({ data: { id: 'test-id' }, error: null }), overrides = {}) {
  const calls = [];
  const handler = createContactHandler({
    getConfig: config,
    sendEmail: async email => { calls.push(email); return sendEmail(email, calls.length); },
    ...overrides,
  });
  return { handler, calls };
}

test('notifies the photographer first, then confirms to the visitor', async () => {
  const { handler, calls } = setup();
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, confirmationSent: true });
  assert.deepEqual(calls.map(email => email.to), [['owner@example.com'], [valid.email]]);
  assert.equal(calls[0].replyTo, valid.email);
});

test('escapes HTML in both e-mails without corrupting the greeting', async () => {
  const { handler, calls } = setup();
  await handler(request({ ...valid, prenoms: 'Marie & <Antoine>', lieu: '<b>Niort</b>', message: '<img src=x> "Bonjour" & merci' }));
  for (const email of calls) {
    assert.ok(email.html.includes('&lt;b&gt;Niort&lt;/b&gt;'));
    assert.ok(email.html.includes('&lt;img src=x&gt; &quot;Bonjour&quot; &amp; merci'));
    assert.ok(!email.html.includes('<img src=x>'));
  }
  assert.match(calls[1].html, />Merci Marie<\/h1>/);
});

test('rejects invalid fields before sending any e-mail', async t => {
  for (const [field, value] of [
    ['email', 'invalid'], ['email', 'a@example.com\r\nBcc: other@example.com'],
    ['email', 'a@example.com,other@example.com'], ['prenoms', {}],
    ['prenoms', '  '], ['lieu', 'x'.repeat(201)], ['lieu', 'Niort\nParis'],
    ['message', 'x'.repeat(5001)], ['message', null],
    ['date', '2027-02-29'], ['date', '2027-13-01'], ['date', '19/06/2027'],
  ]) {
    await t.test(`${field}: ${String(value).slice(0, 40)}`, async () => {
      const { handler, calls } = setup();
      const response = await handler(request({ ...valid, [field]: value }));
      assert.equal(response.status, 400);
      assert.equal((await response.json()).field, field);
      assert.equal(calls.length, 0);
    });
  }
});

test('rejects invalid JSON, wrong shapes and the honeypot', async () => {
  for (const data of ['{', 'null', '[]', '{}', { ...valid, website: 'spam' }]) {
    const { handler, calls } = setup();
    assert.equal((await handler(request(data))).status, 400);
    assert.equal(calls.length, 0);
  }
});

test('rejects oversized bodies, including with no content-length header', async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(request('x'.repeat(24577)))).status, 413);
  assert.equal((await handler(request(valid, { 'Content-Length': '24577' }))).status, 413);
  assert.equal(calls.length, 0);
});

test('rejects unsupported content types', async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(request(valid, { 'Content-Type': 'text/plain' }))).status, 415);
  assert.equal(calls.length, 0);
});

test('returns an unavailable response when the API key is missing', async () => {
  const { handler, calls } = setup(undefined, { getConfig: () => ({ apiKey: '' }) });
  assert.equal((await handler(request())).status, 503);
  assert.equal(calls.length, 0);
});

test('never announces success after a refused or failed notification', async () => {
  for (const result of [{ error: { message: 'private-provider-details' } }, { data: null }, undefined, new Error('private-provider-details')]) {
    const { handler, calls } = setup(async () => {
      if (result instanceof Error) throw result;
      return result;
    });
    const response = await handler(request());
    assert.equal(response.status, 502);
    const body = await response.text();
    assert.equal(JSON.parse(body).success, false);
    assert.ok(!body.includes('private-provider-details'));
    assert.equal(calls.length, 1);
  }
});

test('preserves successful delivery when only the confirmation fails', async () => {
  for (const throws of [false, true]) {
    const { handler, calls } = setup(async (_, index) => {
      if (index === 1) return { data: { id: 'notification-id' } };
      if (throws) throw new Error('provider failure');
      return { error: { message: 'refused' } };
    });
    const response = await handler(request());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, confirmationSent: false });
    assert.equal(calls.length, 2);
  }
});

test('rate limits repeated submissions and resets after the window', async () => {
  let time = 0;
  const { handler, calls } = setup(undefined, { limit: createContactLimiter(() => time) });
  for (let i = 0; i < 3; i++) assert.equal((await handler(request())).status, 200);
  const limited = await handler(request({ ...valid, email: valid.email.toUpperCase() }));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '900');
  assert.equal(calls.length, 6);
  time += 900001;
  assert.equal((await handler(request())).status, 200);
});

test('also bounds requests made with different e-mail addresses', () => {
  const limit = createContactLimiter(() => 0);
  for (let i = 0; i < 20; i++) assert.equal(limit(`person${i}@example.com`), 0);
  assert.equal(limit('another@example.com'), 900);
});
