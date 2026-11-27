// NyayaMitra RAG engine: retrieve -> answer only from retrieved text -> cite -> next steps -> disclaimer, or refuse safely.
const { TfidfIndex } = require("./tfidf");

const THRESHOLD = 0.12, TOP_K = 2;     // below THRESHOLD -> "not enough information"
const DISCLAIMER = "This is general legal information, not legal advice. " +
  "Laws change; please verify and consult a lawyer or legal aid authority for your case.";
const COVERED = "consumer rights, tenant rights and cyber-crime";
const OUT_OF_SCOPE = /\b(divorce|custody|murder|property dispute|inheritance|last will|company law|gst|income tax|bail|court case|labour|salary)\b/i;
const round2 = (x) => Math.round(x * 100) / 100;

class NyayaMitra {
  constructor(entries) {
    this.kb = entries;
    this.index = new TfidfIndex(entries.map((c) => `${c.title}. ${c.text} ${c.law} ${c.section}`));
  }
  retrieve(question, k = TOP_K) {
    return this.index.scores(question).map((s, i) => [s, this.kb[i]]).sort((a, b) => b[0] - a[0]).slice(0, k);
  }
  ask(question) {
    const q = String(question ?? "").trim();
    if (!q) return { status: "empty", answer: "Please type your question.", disclaimer: DISCLAIMER };
    if (OUT_OF_SCOPE.test(q)) return this.refuse(`I only cover ${COVERED} for now.`);
    const hits = this.retrieve(q).filter(([s]) => s >= THRESHOLD);
    if (!hits.length) return this.refuse("I don’t have enough information from my verified sources to answer this.");
    return this.buildAnswer(hits);
  }
  refuse(reason) {
    return { status: "refused", sources: [], next_steps: [], disclaimer: DISCLAIMER,
      answer: `${reason} I currently cover ${COVERED}. For other issues, please consult a lawyer or your District Legal Services Authority (free legal aid).` };
  }
  buildAnswer(hits) {
    const best = hits[0][1], steps = [];
    for (const [, c] of hits) for (const s of c.next_steps || []) if (!steps.includes(s)) steps.push(s);
    return {
      status: "answered", area: best.area,
      answer: hits.map(([, c]) => `${c.title}: ${c.plain ?? c.text}`).join("\n\n"),
      sources: hits.map(([s, c]) => ({ law: c.law, section: c.section, link: c.source, score: round2(s), verified_on: c.verified_on })),
      next_steps: steps, where_to_complain: best.authority || "", disclaimer: DISCLAIMER,
    };
  }
}
module.exports = { NyayaMitra, DISCLAIMER, COVERED };
