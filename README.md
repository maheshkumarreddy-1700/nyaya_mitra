# NyayaMitra – Legal Assistance Platform

NyayaMitra is a web-based legal assistance platform designed to make legal information easier to understand and access. It helps users explore legal sections, understand legal topics, interact through chat, and work with uploaded documents.

## 🚀 Features

- **Legal Information:** Browse legal sections organized by area and law.
- **Legal Assistance:** Access simplified legal information and guidance.
- **Chat System:** Create conversations and maintain chat history.
- **Document Upload:** Upload documents for processing.
- **Document Processing:** Extract and organize text from uploaded documents.
- **User Authentication:** User registration, login, and session management.
- **Dashboard:** View application statistics and relevant information.

## 🛠️ Technology Stack

| Technology            | Purpose                   |
| --------------------- | ------------------------- |
| Node.js               | Backend runtime           |
| Express.js            | Web server and API        |
| SQLite                | Current database          |
| PostgreSQL / Supabase | Target database migration |
| JavaScript            | Application logic         |
| Multer                | File uploads              |
| pdf-parse             | PDF text extraction       |

## 📁 Project Structure

```text
nyayamitra-node/
│
├── server.js
├── package.json
├── package-lock.json
├── initDb.js
├── nyayamitra.db
│
├── src/
│   ├── db.js
│   ├── auth.js
│   ├── service.js
│   ├── engine.js
│   └── docindex.js
│
├── data/
│   └── knowledge_base.json
│
└── README.md
```

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/maheshkumarreddy-1700/nyaya_mitra.git
```

### 2. Navigate to the project folder

```bash
cd nyayamitra-node
```

### 3. Install dependencies

```bash
npm install
```

### 4. Start the application

```bash
node server.js
```

Open your browser and visit the local URL displayed in your terminal.

## 🗄️ Database Information

The project currently uses SQLite for storing application data.

The database contains seven main tables:

1. `users` – User account information.
2. `sessions` – Authentication sessions.
3. `sections` – Legal information and sections.
4. `chats` – User conversations.
5. `messages` – Chat messages.
6. `documents` – Uploaded document information.
7. `doc_chunks` – Extracted document text.

### Supabase Migration

The project is being migrated from SQLite to Supabase PostgreSQL.

The migration is intended to preserve existing record IDs and relationships between tables.

**Migration status:** In progress.

## 🔐 Security

- Keep database credentials and environment variables private.
- Never upload `.env` files or database passwords to GitHub.
- Use secure authentication and session handling.
- Validate user input and uploaded files.

## 🔮 Future Improvements

- Complete the Supabase PostgreSQL migration.
- Improve legal search and information retrieval.
- Enhance document analysis.
- Improve the user interface and experience.
- Add more legal information and resources.
- Improve application security and performance.

## 👨‍💻 Project Information

**Project Name:** NyayaMitra
**Project Type:** Web-Based Legal Assistance Platform
**Backend:** Node.js and Express.js
**Database:** SQLite 
**GitHub:** [NyayaMitra Repository](https://github.com/maheshkumarreddy-1700/nyaya_mitra.git)

---

*NyayaMitra aims to make legal information more accessible and understandable through technology.*

**Disclaimer:** NyayaMitra is an informational tool and does not replace professional legal advice.
