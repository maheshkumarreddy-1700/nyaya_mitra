// PostgreSQL database layer for Supabase.
// Requires SUPABASE_DB_URL to be set in the environment.
const { Pool } = require('pg');

const connectionString = process.env.SUPABASE_DB_URL;
if (!connectionString) {
  throw new Error('SUPABASE_DB_URL is missing. Set it before starting NyayaMitra.');
}

const pool = new Pool({
  connectionString,
  // Supabase requires TLS. Prefer certificate verification when your environment
  // has the appropriate CA certificates installed.
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

const now = () => Date.now() / 1000;
const n = (value) => Number(value || 0);

async function init() {
  await pool.query('SELECT 1');
  await pool.query('DELETE FROM sessions WHERE expires < $1', [now()]);
}

async function close() { await pool.end(); }

// ---------- users and sessions ----------
async function createUser(name, email, pwHash) {
  try {
    const result = await pool.query(
      'INSERT INTO users(name, email, pw_hash, created) VALUES ($1,$2,$3,$4) RETURNING id',
      [name, email, pwHash, now()]
    );
    return n(result.rows[0].id);
  } catch (error) {
    if (error.code === '23505') return null;
    throw error;
  }
}

async function getUserByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE email = $1 LIMIT 1', [email]);
  return result.rows[0] || null;
}

async function addSession(tokenHash, userId, expires) {
  return pool.query(
    'INSERT INTO sessions(token_hash, user_id, created, expires) VALUES ($1,$2,$3,$4)',
    [tokenHash, userId, now(), expires]
  );
}

async function getSessionUser(tokenHash) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires > $2 LIMIT 1`,
    [tokenHash, now()]
  );
  return result.rows[0] || null;
}

async function deleteSession(tokenHash) {
  return pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

// ---------- legal sections ----------
async function importSections(entries, replace = true) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (replace) await client.query('DELETE FROM sections');
    const sql = `INSERT INTO sections
      (id, area, law, section, title, text, plain, next_steps, authority, source, verified_on)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (id) DO UPDATE SET
        area=EXCLUDED.area, law=EXCLUDED.law, section=EXCLUDED.section,
        title=EXCLUDED.title, text=EXCLUDED.text, plain=EXCLUDED.plain,
        next_steps=EXCLUDED.next_steps, authority=EXCLUDED.authority,
        source=EXCLUDED.source, verified_on=EXCLUDED.verified_on`;
    for (const e of entries) {
      await client.query(sql, [
        e.id, e.area ?? null, e.law ?? null, e.section ?? null, e.title ?? null,
        e.text ?? null, e.plain ?? null, JSON.stringify(e.next_steps || []),
        e.authority || '', e.source || '', e.verified_on || ''
      ]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function loadSections(area) {
  const result = area
    ? await pool.query('SELECT * FROM sections WHERE area = $1 ORDER BY area, law, id', [area])
    : await pool.query('SELECT * FROM sections ORDER BY area, law, id');
  return result.rows.map((row) => {
    const data = { ...row, next_steps: Array.isArray(row.next_steps) ? row.next_steps : JSON.parse(row.next_steps || '[]') };
    if (data.plain === null) delete data.plain;
    return data;
  });
}

async function stats(userId) {
  const [sectionCount, lawCount, areaRows, userCount, chatCount, messageCount] = await Promise.all([
    pool.query('SELECT COUNT(*) AS count FROM sections'),
    pool.query('SELECT COUNT(DISTINCT law) AS count FROM sections'),
    pool.query('SELECT area, COUNT(*) AS count FROM sections GROUP BY area'),
    pool.query('SELECT COUNT(*) AS count FROM users'),
    userId == null
      ? pool.query('SELECT COUNT(*) AS count FROM chats')
      : pool.query('SELECT COUNT(*) AS count FROM chats WHERE user_id = $1', [userId]),
    userId == null
      ? pool.query('SELECT COUNT(*) AS count FROM messages')
      : pool.query('SELECT COUNT(*) AS count FROM messages m JOIN chats c ON c.id = m.chat_id WHERE c.user_id = $1', [userId]),
  ]);
  const areas = {};
  for (const row of areaRows.rows) areas[row.area] = n(row.count);
  return {
    sections: n(sectionCount.rows[0].count), laws: n(lawCount.rows[0].count), areas,
    users: n(userCount.rows[0].count), chats: n(chatCount.rows[0].count),
    messages: n(messageCount.rows[0].count),
  };
}

// ---------- chats ----------
async function createChat(title, userId) {
  const result = await pool.query(
    'INSERT INTO chats(title, created, updated, user_id) VALUES ($1,$2,$3,$4) RETURNING id',
    [String(title).slice(0, 60), now(), now(), userId]
  );
  return n(result.rows[0].id);
}

async function addMessage(chatId, role, content, payload = null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO messages(chat_id, role, content, payload, created) VALUES ($1,$2,$3,$4,$5)',
      [chatId, role, content, payload === null ? null : JSON.stringify(payload), now()]
    );
    await client.query('UPDATE chats SET updated = $1 WHERE id = $2', [now(), chatId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function listChats(userId, limit = 50) {
  const result = await pool.query(
    `SELECT c.id, c.title, c.updated,
      (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id AND m.role = 'user') AS questions
     FROM chats c WHERE c.user_id = $1 ORDER BY c.updated DESC LIMIT $2`,
    [userId, limit]
  );
  return result.rows.map((row) => ({ ...row, questions: n(row.questions) }));
}

async function getChat(chatId, userId) {
  const chatResult = await pool.query('SELECT * FROM chats WHERE id = $1 AND user_id = $2', [chatId, userId]);
  const chat = chatResult.rows[0];
  if (!chat) return null;
  const messageResult = await pool.query(
    'SELECT role, content, payload, created FROM messages WHERE chat_id = $1 ORDER BY id', [chatId]
  );
  const messages = messageResult.rows.map((m) => ({
    ...m, payload: m.payload ? (typeof m.payload === 'string' ? JSON.parse(m.payload) : m.payload) : null,
  }));
  return { ...chat, messages };
}

async function deleteChat(chatId, userId) {
  const result = await pool.query('DELETE FROM chats WHERE id = $1 AND user_id = $2', [chatId, userId]);
  return result.rowCount > 0;
}

// ---------- uploaded documents ----------
async function saveDocument(userId, name, nPages, chunks) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'INSERT INTO documents(name, pages, created, user_id) VALUES ($1,$2,$3,$4) RETURNING id',
      [name, nPages, now(), userId]
    );
    const id = n(result.rows[0].id);
    for (const chunk of chunks) {
      await client.query('INSERT INTO doc_chunks(doc_id, page, text) VALUES ($1,$2,$3)', [id, chunk.page, chunk.text]);
    }
    await client.query('COMMIT');
    return id;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getDocument(docId, userId) {
  const result = await pool.query('SELECT * FROM documents WHERE id = $1 AND user_id = $2', [docId, userId]);
  const document = result.rows[0];
  if (!document) return null;
  const chunks = await pool.query('SELECT page, text FROM doc_chunks WHERE doc_id = $1 ORDER BY id', [docId]);
  return { ...document, chunks: chunks.rows };
}

async function deleteDocument(docId, userId) {
  const result = await pool.query('DELETE FROM documents WHERE id = $1 AND user_id = $2', [docId, userId]);
  return result.rowCount > 0;
}

module.exports = {
  init, close, createUser, getUserByEmail, addSession, getSessionUser, deleteSession,
  importSections, loadSections, stats, createChat, addMessage, listChats, getChat,
  deleteChat, saveDocument, getDocument, deleteDocument,
};
