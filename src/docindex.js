// Read an uploaded PDF, split it into passages, and search them.
const { TfidfIndex } = require("./tfidf");
const DOC_THRESHOLD = 0.15;

async function extractPages(buffer) {
  const pdf = require("pdf-parse");                 // loaded only when a PDF is uploaded
  const pages = [];
  await pdf(buffer, {
    pagerender: async (pageData) => {
      const tc = await pageData.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false });
      let text = "", lastY = null;
      for (const item of tc.items) {
        const y = item.transform[5];
        text += lastY === null || lastY === y ? item.str : "\n" + item.str;
        lastY = y;
      }
      pages.push(text);
      return text;
    },
  });
  return pages;
}

function chunkPages(pages, maxLen = 400) {
  const chunks = [];
  pages.forEach((text, i) => {
    let cur = "";
    for (const s of text.replace(/\s+/g, " ").split(/(?<=[.;:?!])\s+/)) {
      if (cur && cur.length + s.length > maxLen) { chunks.push({ page: i + 1, text: cur.trim() }); cur = s; }
      else cur += " " + s;
    }
    if (cur.trim().length > 20) chunks.push({ page: i + 1, text: cur.trim() });
  });
  return chunks;
}

class DocIndex {
  constructor(name, chunks) {
    this.name = name; this.chunks = chunks; this.ok = chunks.length > 0;    // not ok for scanned PDFs (no text)
    if (this.ok) this.index = new TfidfIndex(chunks.map((c) => c.text));
  }
  search(question, k = 2) {
    if (!this.ok) return [];
    return this.index.scores(question).map((s, i) => [s, this.chunks[i]]).sort((a, b) => b[0] - a[0]).slice(0, k)
      .filter(([s]) => s >= DOC_THRESHOLD).map(([s, c]) => ({ score: Math.round(s * 100) / 100, ...c }));
  }
}
module.exports = { extractPages, chunkPages, DocIndex };
