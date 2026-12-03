'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword, validatePasswordStrength } = require('../lib/password');

test('hash is scrypt format and verifies', () => {
  const hash = hashPassword('Passw0rd123');
  assert.ok(hash.startsWith('scrypt$16384$8$1$'));
  const parts = hash.split('$');
  assert.equal(parts.length, 6);
  assert.ok(verifyPassword('Passw0rd123', hash));
  assert.ok(!verifyPassword('Passw0rd124', hash));
});

test('wrong password fails', () => {
  const hash = hashPassword('CorrectHorse1');
  assert.equal(verifyPassword('wrongpass1', hash), false);
  assert.equal(verifyPassword('', hash), false);
  assert.equal(verifyPassword('CorrectHorse1', 'not-a-hash'), false);
  assert.equal(verifyPassword('CorrectHorse1', ''), false);
});

test('strength rule', () => {
  assert.equal(validatePasswordStrength('123456'), null); // 6 位通过
  assert.notEqual(validatePasswordStrength('12345'), null); // 太短
  assert.notEqual(validatePasswordStrength('a'.repeat(129)), null); // 太长
  assert.notEqual(validatePasswordStrength(undefined), null);
});
