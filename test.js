// Basic connectivity and data smoke test for the Supabase PostgreSQL backend.
const db = require('./src/db');
const service = require('./src/service');

(async () => {
  await db.init();
  await service.init();
  const stats = await db.stats();
  const sections = await db.loadSections();
  console.log('Supabase connection: PASS');
  console.log('Legal sections loaded:', sections.length);
  console.log('Database statistics:', stats);
  if (!sections.length) throw new Error('No legal sections found. Run npm run init-db if this is a fresh database.');
  await db.close();
  console.log('Smoke test: PASS');
})().catch(async (error) => {
  console.error('Smoke test: FAIL');
  console.error(error.message);
  try { await db.close(); } catch {}
  process.exit(1);
});
