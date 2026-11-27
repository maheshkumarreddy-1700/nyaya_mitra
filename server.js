// NyayaMitra backend (Node.js + Express + Supabase PostgreSQL). Run: npm start
const express = require('express');
const multer = require('multer');
const path = require('path');
const auth = require('./src/auth');
const db = require('./src/db');
const service = require('./src/service');

const COOKIE = 'nm_session';
const FRONT = path.join(__dirname, 'frontend');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function cookies(req) {
  const output = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) output[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return output;
}
const tokenOf = (req) => cookies(req)[COOKIE];
const requireUser = wrap(async (req, res, next) => {
  const user = await auth.userFromToken(tokenOf(req));
  if (!user) return next(new HttpError(401, 'Please log in'));
  req.user = user;
  next();
});
const setCookie = (res, token) => res.cookie(COOKIE, token, {
  httpOnly: true, sameSite: 'lax', path: '/', maxAge: auth.SESSION_DAYS * 86400 * 1000,
  secure: process.env.NODE_ENV === 'production',
});
const intParam = (value) => { const number = Number(value); if (!Number.isInteger(number)) throw new HttpError(422, 'Invalid id'); return number; };
const asHttp = (error) => (error instanceof auth.AuthError ? new HttpError(error.status, error.message) : error);

// Accounts
app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password } = req.body || {};
  try { const [user, token] = await auth.register(name, email, password); setCookie(res, token); res.json(user); }
  catch (error) { throw asHttp(error); }
}));
app.post('/api/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  try { const [user, token] = await auth.login(email, password); setCookie(res, token); res.json(user); }
  catch (error) { throw asHttp(error); }
}));
app.post('/api/logout', wrap(async (req, res) => {
  await auth.endSession(tokenOf(req));
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
}));
app.get('/api/me', requireUser, (req, res) => res.json(req.user));

// App endpoints (login required)
app.get('/api/health', (req, res) => res.json({ status: 'ok', sections_loaded: service.ready() }));
app.post('/api/ask', requireUser, wrap(async (req, res) => {
  const { question, chat_id = null, doc_id = null } = req.body || {};
  if (typeof question !== 'string') throw new HttpError(422, 'question is required');
  res.json(await service.askQuestion(req.user.id, question, chat_id, doc_id));
}));
app.get('/api/chats', requireUser, wrap(async (req, res) => res.json(await db.listChats(req.user.id))));
app.get('/api/chats/:id', requireUser, wrap(async (req, res) => {
  const chat = await db.getChat(intParam(req.params.id), req.user.id);
  if (!chat) throw new HttpError(404, 'Chat not found');
  res.json(chat);
}));
app.delete('/api/chats/:id', requireUser, wrap(async (req, res) => {
  const id = intParam(req.params.id);
  if (!(await db.deleteChat(id, req.user.id))) throw new HttpError(404, 'Chat not found');
  res.json({ deleted: id });
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }).single('file');
app.post('/api/upload', requireUser, (req, res, next) => {
  upload(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') return res.json({ ok: false, message: 'That file is over 20 MB. Please choose a smaller PDF.' });
      return next(new HttpError(400, 'Upload failed'));
    }
    if (!req.file) return next(new HttpError(422, 'No file uploaded'));
    service.uploadPdf(req.user.id, req.file.originalname || 'document.pdf', req.file.buffer)
      .then((result) => res.json(result)).catch(next);
  });
});
app.delete('/api/documents/:id', requireUser, wrap(async (req, res) => {
  const id = intParam(req.params.id);
  if (!(await service.removeDocument(req.user.id, id))) throw new HttpError(404, 'Document not found');
  res.json({ deleted: id });
}));
app.get('/api/sections', requireUser, wrap(async (req, res) => res.json(await db.loadSections(req.query.area || undefined))));
app.get('/api/stats', requireUser, wrap(async (req, res) => res.json(await db.stats(req.user.id))));
app.post('/api/reload', requireUser, wrap(async (req, res) => res.json({ sections_loaded: await service.reloadKnowledge() })));
app.use('/api', (req, res) => res.status(404).json({ detail: 'Not found' }));

// Pages
app.use('/static', express.static(FRONT));
app.get('/login', (req, res, next) => {
  auth.userFromToken(tokenOf(req)).then((user) => user ? res.redirect('/') : res.sendFile(path.join(FRONT, 'login.html'))).catch(next);
});
app.get('/', (req, res, next) => {
  auth.userFromToken(tokenOf(req)).then((user) => user ? res.sendFile(path.join(FRONT, 'index.html')) : res.redirect('/login')).catch(next);
});

app.use((error, req, res, next) => {
  const status = error.status || error.statusCode || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ detail: status >= 500 ? 'Server error' : error.message });
});

module.exports = app;
if (require.main === module) {
  const PORT = Number(process.env.PORT) || 8000;
  (async () => {
    await db.init();
    await service.init();
    app.listen(PORT, '127.0.0.1', () => console.log(`NyayaMitra running at http://localhost:${PORT}`));
  })().catch((error) => {
    console.error('Could not start NyayaMitra. Check SUPABASE_DB_URL and database connectivity.');
    console.error(error.message);
    process.exit(1);
  });
}
