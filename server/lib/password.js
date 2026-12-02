'use strict';
const crypto = require('node:crypto');

const SCRYPT = { N: 16384, r: 8, p: 1 };
const KEY_LEN = 64;

/** 存储格式：scrypt$N$r$p$<salt b64>$<hash b64> */
function hashPassword(plain) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(plain), salt, KEY_LEN, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || N <= 0 || r <= 0 || p <= 0) return false;
  let salt, expected;
  try {
    salt = Buffer.from(parts[4], 'base64');
    expected = Buffer.from(parts[5], 'base64');
  } catch {
    return false;
  }
  if (salt.length < 8 || expected.length < 32) return false;
  const actual = crypto.scryptSync(plain, salt, expected.length, { N, r, p });
  return crypto.timingSafeEqual(actual, expected);
}

/** 密码规则：10–128 位，至少 1 字母 + 1 数字。返回错误信息或 null。 */
function validatePasswordStrength(plain) {
  if (typeof plain !== 'string') return '密码必须是字符串';
  if (plain.length < 10 || plain.length > 128) return '密码长度需在 10–128 位之间';
  if (!/[a-zA-Z]/.test(plain)) return '密码至少需要包含 1 个字母';
  if (!/[0-9]/.test(plain)) return '密码至少需要包含 1 个数字';
  return null;
}

module.exports = { hashPassword, verifyPassword, validatePasswordStrength };
