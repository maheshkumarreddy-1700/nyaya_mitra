// TF-IDF search (same maths as scikit-learn's TfidfVectorizer: stop words, 1-2 word phrases, sublinear tf, smooth idf, L2 norm).
const STOP = require("./stopwords");

const tokenize = (text) => (text.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || []).filter((t) => !STOP.has(t));
function ngrams(text) {
  const t = tokenize(text), g = [...t];
  for (let i = 0; i < t.length - 1; i++) g.push(t[i] + " " + t[i + 1]);
  return g;
}

class TfidfIndex {
  constructor(docs) {
    this.N = docs.length; this.df = new Map();
    const grams = docs.map(ngrams);
    for (const g of grams) for (const w of new Set(g)) this.df.set(w, (this.df.get(w) || 0) + 1);
    this.vecs = grams.map((g) => this.vectorize(g));
  }
  idf(w) { return Math.log((1 + this.N) / (1 + (this.df.get(w) || 0))) + 1; }
  vectorize(grams) {
    const tf = new Map();
    for (const w of grams) tf.set(w, (tf.get(w) || 0) + 1);
    const v = new Map(); let norm = 0;
    for (const [w, c] of tf) {
      if (!this.df.has(w)) continue;                       // words never seen in the documents are ignored
      const x = (1 + Math.log(c)) * this.idf(w); v.set(w, x); norm += x * x;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [w, x] of v) v.set(w, x / norm);
    return v;
  }
  scores(query) {
    const q = this.vectorize(ngrams(query));
    return this.vecs.map((d) => { let s = 0; for (const [w, x] of q) { const y = d.get(w); if (y) s += x * y; } return s; });
  }
}
module.exports = { TfidfIndex };
