// Load the bundled legal knowledge base into Supabase PostgreSQL: npm run init-db
const fs = require('fs');
const path = require('path');
const db = require('./src/db');

(async () => {
  const entries = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'knowledge_base.json'), 'utf8'));
  await db.init();
  await db.importSections(entries, true);
  console.log('Supabase database ready:', await db.stats());
  await db.close();
})().catch((error) => {
  console.error('Could not initialize Supabase database:', error.message);
  process.exit(1);
});
