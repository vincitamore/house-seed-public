import { test, expect, afterEach } from 'bun:test';
import { daemonBaseUrl, daemonGet, DaemonError } from './daemon';

const savedUrl = process.env.VITRUM_URL;
afterEach(() => {
  if (savedUrl === undefined) delete process.env.VITRUM_URL;
  else process.env.VITRUM_URL = savedUrl;
});

test('daemonBaseUrl honors VITRUM_URL', () => {
  process.env.VITRUM_URL = 'http://example.test:1234';
  expect(daemonBaseUrl()).toBe('http://example.test:1234');
});

test('daemonBaseUrl defaults to loopback :3850 (the Bun daemon)', () => {
  delete process.env.VITRUM_URL;
  delete process.env.VITRUM_PORT;
  expect(daemonBaseUrl()).toBe('http://127.0.0.1:3850');
});

test('daemonBaseUrl honors VITRUM_PORT (3847 = legacy daemon)', () => {
  delete process.env.VITRUM_URL;
  process.env.VITRUM_PORT = '3847';
  try {
    expect(daemonBaseUrl()).toBe('http://127.0.0.1:3847');
  } finally {
    delete process.env.VITRUM_PORT;
  }
});

test('daemonGet throws DAEMON_UNAVAILABLE when nothing is listening', async () => {
  process.env.VITRUM_URL = 'http://127.0.0.1:59999'; // nothing listens here
  let caught: unknown;
  try {
    await daemonGet('/api/graph');
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(DaemonError);
  expect((caught as DaemonError).code).toBe('DAEMON_UNAVAILABLE');
});
