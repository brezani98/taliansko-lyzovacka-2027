import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummy = `${'0'.repeat(32)}:${'0'.repeat(64)}`;

async function passwordKey(password, salt, secret) {
  return derive(`${password}\0${secret}`, Buffer.from(salt, 'hex'), 32, options);
}

export async function makePassword(password, secret) {
  const salt = randomBytes(16).toString('hex');
  const digest = await passwordKey(password, salt, secret);
  return `${salt}:${digest.toString('hex')}`;
}

export async function verifyPassword(password, stored, secret) {
  const [salt, digest] = (stored || dummy).split(':');
  const derived = await passwordKey(password, salt, secret);
  return timingSafeEqual(derived, Buffer.from(digest, 'hex')) && Boolean(stored);
}
