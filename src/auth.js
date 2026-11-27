// Accounts and login: PBKDF2 password hashing and random session tokens.
const crypto = require('crypto');
const { promisify } = require('util');
const db = require('./db');

const pbkdf2 = promisify(crypto.pbkdf2);
const ITERATIONS = 200000, SESSION_DAYS = 7, MAX_FAILS = 5, LOCK_SECONDS = 300;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

class AuthError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await pbkdf2(password, salt, ITERATIONS, 32, 'sha256');
  return `pbkdf2$${ITERATIONS}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  try {
    const [, iterations, salt, hash] = stored.split('$');
    const calculated = await pbkdf2(password, Buffer.from(salt, 'hex'), parseInt(iterations, 10), 32, 'sha256');
    const expected = Buffer.from(hash, 'hex');
    return calculated.length === expected.length && crypto.timingSafeEqual(calculated, expected);
  } catch { return false; }
}

let DUMMY = null;
const fails = new Map();
const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function newSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.addSession(tokenHash(token), userId, Date.now() / 1000 + SESSION_DAYS * 86400);
  return token;
}

async function userFromToken(token) {
  return token ? db.getSessionUser(tokenHash(token)) : null;
}

async function endSession(token) {
  if (token) await db.deleteSession(tokenHash(token));
}

async function register(name, email, password) {
  name = String(name ?? '').trim();
  email = String(email ?? '').trim().toLowerCase();
  password = String(password ?? '');
  if (name.length < 1 || name.length > 60) throw new AuthError('Please enter your name (up to 60 characters).');
  if (!EMAIL_RE.test(email) || email.length > 120) throw new AuthError('Please enter a valid email address.');
  if (password.length < 8) throw new AuthError('Password must be at least 8 characters.');
  if (password.length > 200) throw new AuthError('Password is too long.');
  const id = await db.createUser(name, email, await hashPassword(password));
  if (id === null) throw new AuthError('An account with this email already exists. Please log in.', 409);
  return [{ id, name, email }, await newSession(id)];
}

async function login(email, password) {
  email = String(email ?? '').trim().toLowerCase();
  password = String(password ?? '');
  const failure = fails.get(email) || { count: 0, until: 0 };
  if (failure.until > Date.now() / 1000) throw new AuthError('Too many failed attempts. Please wait a few minutes and try again.', 429);
  DUMMY = DUMMY || await hashPassword('not-a-real-password');
  const user = await db.getUserByEmail(email);
  const valid = await verifyPassword(password, user ? user.pw_hash : DUMMY);
  if (!(user && valid)) {
    failure.count += 1;
    failure.until = failure.count >= MAX_FAILS ? Date.now() / 1000 + LOCK_SECONDS : 0;
    fails.set(email, failure);
    throw new AuthError('Incorrect email or password.', 401);
  }
  fails.delete(email);
  return [{ id: Number(user.id), name: user.name, email: user.email }, await newSession(Number(user.id))];
}

module.exports = { SESSION_DAYS, AuthError, hashPassword, verifyPassword, register, login, userFromToken, endSession, newSession, _fails: fails };
