import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import { integrationPoolConfig } from '../server/integrationDb.ts';

const example = 'postgresql://test_user:fake-password@db.example.invalid:5432/postgres';
test('integration DB uses the official pinned public CA and strict TLS in pg', () => {
  const config = integrationPoolConfig(example + '?sslmode=verify-full');
  assert.equal(config.connectionString, example);
  const ssl = config.ssl as {ca: string; rejectUnauthorized: boolean};
  assert.equal(ssl.rejectUnauthorized, true);
  assert.equal(new X509Certificate(ssl.ca).fingerprint256,
    '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA');
  const client = new pg.Client(config);
  assert.equal(client.ssl, config.ssl);
  assert.equal(client.host, 'db.example.invalid');
});
test('integration DB rejects TLS downgrades and conflicting URL options', () => {
  for (const suffix of ['', '?sslmode=disable', '?sslmode=require', '?sslmode=verify-ca',
    '?sslmode=verify-full&ssl=0', '?sslmode=verify-full&sslrootcert=/tmp/other',
    '?sslmode=verify-full&sslmode=disable', '?sslmode=verify-full&host=other.invalid',
    '?sslmode=verify-full&uselibpqcompat=true']) {
    assert.throws(() => integrationPoolConfig(example + suffix), /requires sslmode=verify-full/);
  }
  assert.throws(() => integrationPoolConfig('invalid-secret'), (error: Error) =>
    !error.message.includes('invalid-secret'));
});
