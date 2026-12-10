import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { assertPublicHttpUrl, isPrivateIp } from './validateUrl.js';

describe('isPrivateIp', () => {
  test('blocks loopback, private, link-local, and shared ranges', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.20',
      '169.254.169.254',
      '0.0.0.0',
      '100.64.0.1',
      '224.0.0.1',
      '255.255.255.255',
      '::1',
      '0::1',
      '::',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.8',
    ]) {
      assert.equal(isPrivateIp(ip), true, ip);
    }
  });

  test('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '100.63.0.1', '192.167.1.1', '::ffff:8.8.8.8']) {
      assert.equal(isPrivateIp(ip), false, ip);
    }
  });
});

describe('assertPublicHttpUrl', () => {
  test('rejects non-http URLs, credentials, localhost, and private IPs', async () => {
    await assert.rejects(() => assertPublicHttpUrl('not a url'), /http or https/);
    await assert.rejects(() => assertPublicHttpUrl('ftp://example.com'), /Only http and https/);
    await assert.rejects(() => assertPublicHttpUrl('javascript:alert(1)'), /Only http and https/);
    await assert.rejects(() => assertPublicHttpUrl('http://user:pass@example.com'), /username or password/);
    await assert.rejects(() => assertPublicHttpUrl('http://localhost/admin'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://foo.localhost'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://127.0.0.1'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://2130706433'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://127.1'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://[::1]/'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://10.0.0.5/secret'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://192.168.0.12'), /private/i);
    await assert.rejects(() => assertPublicHttpUrl('http://169.254.169.254'), /private/i);
  });

  test('accepts a public URL', async () => {
    const url = await assertPublicHttpUrl('https://example.com/docs');
    assert.equal(url.hostname, 'example.com');
    assert.equal(url.protocol, 'https:');
  });
});
