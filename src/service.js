// Logic between web routes, the legal-answer engine and PostgreSQL.
const db = require('./db');
const { NyayaMitra } = require('./engine');
const { DocIndex, extractPages, chunkPages } = require('./docindex');

let bot = new NyayaMitra([]);
const docCache = new Map();

async function init() { bot = new NyayaMitra(await db.loadSections()); }
async function reloadKnowledge() { bot = new NyayaMitra(await db.loadSections()); return bot.kb.length; }
function ready() { return bot.kb.length; }

async function docIndex(userId, docId) {
  const key = `${userId}:${docId}`;
  if (!docCache.has(key)) {
    const document = await db.getDocument(docId, userId);
    docCache.set(key, document ? new DocIndex(document.name, document.chunks) : null);
  }
  return docCache.get(key);
}

async function askQuestion(userId, question, chatId = null, docId = null) {
  question = String(question ?? '').trim();
  if (!question) { const error = new Error('Please type a question.'); error.status = 400; throw error; }
  const result = bot.ask(question);
  let docHits = [], docName = null;
  if (docId) {
    const index = await docIndex(userId, docId);
    if (index && index.ok) { docHits = index.search(question); docName = index.name; }
  }
  if (chatId == null || !(await db.getChat(chatId, userId))) chatId = await db.createChat(question, userId);
  const payload = { answer: result, doc_hits: docHits, doc_name: docName };
  await db.addMessage(chatId, 'user', question);
  await db.addMessage(chatId, 'assistant', result.answer, payload);
  return { chat_id: chatId, ...payload };
}

async function uploadPdf(userId, filename, buffer) {
  if (buffer.length > 20 * 1024 * 1024) return { ok: false, message: 'That file is over 20 MB. Please choose a smaller PDF.' };
  let pages;
  try { pages = await extractPages(buffer); }
  catch { return { ok: false, message: 'I couldn’t read that PDF. It may be damaged or password-protected.' }; }
  const chunks = chunkPages(pages);
  if (!chunks.length) return { ok: false, message: 'No text found. This may be a scanned PDF (OCR is not supported yet).' };
  const docId = await db.saveDocument(userId, filename, pages.length, chunks);
  docCache.delete(`${userId}:${docId}`);
  return { ok: true, doc_id: docId, name: filename, pages: pages.length, passages: chunks.length };
}

async function removeDocument(userId, docId) {
  docCache.delete(`${userId}:${docId}`);
  return db.deleteDocument(docId, userId);
}

module.exports = { init, reloadKnowledge, ready, askQuestion, uploadPdf, removeDocument };
