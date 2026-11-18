const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('frontend API client selects Live Server origin and reports backend/session errors', async () => {
  let fetchBehavior = async () => { throw new TypeError('offline'); };
  let lastRequest;
  const events = [];
  const context = {
    window: { location: { port: '5500', protocol: 'http:', hostname: '127.0.0.1' } },
    document: {
      cookie: 'csrfToken=csrf-test-token',
      dispatchEvent(event) { events.push(event.type); }
    },
    Headers,
    FormData,
    CustomEvent: class CustomEvent { constructor(type) { this.type = type; } },
    fetch: async (url, options) => {
      lastRequest = { url, options };
      return fetchBehavior(url, options);
    }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../client/js/api.js'), 'utf8'), context);
  const api = context.window.PortalAPI;

  await assert.rejects(api.get('/listings'), /service is not connected/i);
  assert.equal(lastRequest.url, 'http://127.0.0.1:3000/api/v1/listings');
  assert.equal(lastRequest.options.credentials, 'include');

  await assert.rejects(api.post('/auth/logout', {}), /service is not connected/i);
  assert.equal(lastRequest.options.headers.get('X-CSRF-Token'), 'csrf-test-token');
  assert.equal(lastRequest.options.headers.get('Content-Type'), 'application/json');

  fetchBehavior = async () => ({ status: 404, ok: false, headers: new Headers({ 'content-type': 'text/html' }) });
  await assert.rejects(api.get('/listings'), (error) => error.status === 404 && /API is unavailable/i.test(error.message));

  fetchBehavior = async () => ({
    status: 422,
    ok: false,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ error: { message: 'Validation failed.' } })
  });
  await assert.rejects(api.post('/auth/register', {}), (error) => error.status === 422 && error.message === 'Validation failed.');

  fetchBehavior = async () => ({
    status: 401,
    ok: false,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ error: { message: 'Your session has expired.' } })
  });
  await assert.rejects(api.get('/auth/me'), (error) => error.status === 401);
  assert.ok(events.includes('portal:session-expired'));
});
