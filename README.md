# NyayaMitra — Supabase PostgreSQL backend

This version uses Supabase PostgreSQL through the `pg` package. The SQLite database is no longer used by the running application.

## Requirements

- Node.js 22.13 or newer
- A Supabase project with the seven NyayaMitra tables already created
- The SQLite-to-Supabase migration completed, if you need to retain existing user/chat/document data

## 1. Install dependencies

```powershell
npm install
```

## 2. Configure the database connection

In PowerShell, set the connection string supplied by Supabase. Use the Session pooler URI if Direct connection is unavailable on your network.

```powershell
$env:SUPABASE_DB_URL="PASTE_YOUR_SUPABASE_POSTGRES_URI_HERE"
```

Keep the URI private. Do not commit it or paste it into source files. If the password contains URL-reserved characters, URL-encode them in the URI. Use a newly rotated password if an earlier one was exposed.

## 3. Start the application

```powershell
npm start
```

Open http://localhost:8000

The server checks the PostgreSQL connection and loads legal sections from the `sections` table before listening.

## 4. Check the database

```powershell
npm test
```

The smoke test checks the Supabase connection and confirms that legal sections are present.

## 5. Reload the bundled legal knowledge base (only if needed)

This replaces the current `sections` table contents with `data/knowledge_base.json`:

```powershell
npm run init-db
```

Do not run this if you have manually curated legal sections in Supabase that you do not want replaced.

## Notes

- Existing migrated user IDs, session hashes, chats, messages, documents and document chunks remain in Supabase.
- `nyayamitra.db` is retained separately as a local backup; the application no longer reads it.
- Keep the SQLite file until you have verified login, legal search, chat history and PDF upload against Supabase.
