const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");

function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
}

function getSql() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not configured.");
  }
  return neon(url);
}

let schemaReadyPromise = null;
let schemaReadyForUrl = null;

/**
 * Lazily ensure required PostgreSQL tables exist once per cold start.
 */
async function ensureSchema() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not configured.");
  }

  if (schemaReadyPromise && schemaReadyForUrl === url) {
    return schemaReadyPromise;
  }

  schemaReadyForUrl = url;
  const sql = neon(url);

  schemaReadyPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        question_count INTEGER NOT NULL DEFAULT 0,
        answer_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        category TEXT NOT NULL,
        owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS answers (
        id TEXT PRIMARY KEY,
        ref_question TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        answer_txt TEXT NOT NULL,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_answers_ref_question ON answers(ref_question)
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    schemaReadyForUrl = null;
    throw err;
  });

  return schemaReadyPromise;
}

function generateId() {
  return crypto.randomBytes(12).toString("hex");
}

async function ping() {
  await ensureSchema();
  const sql = getSql();
  await sql`SELECT 1`;
  return true;
}

async function findUserById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, username, email, password, question_count, answer_count
    FROM users
    WHERE id = ${id}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function findUserByEmail(email) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, username, email, password, question_count, answer_count
    FROM users
    WHERE LOWER(email) = LOWER(${email})
    LIMIT 1
  `;
  return rows[0] || null;
}

async function findUserByUsername(username) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, username, email, password, question_count, answer_count
    FROM users
    WHERE username = ${username}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function createUser({ username, email, passwordHash }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO users (id, username, email, password, question_count, answer_count)
    VALUES (${id}, ${username}, ${email.toLowerCase()}, ${passwordHash}, 0, 0)
    RETURNING id, username, email, question_count, answer_count
  `;
  return rows[0];
}

async function listUsers() {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT id, username, question_count, answer_count
    FROM users
  `;
}

async function findQuestionsByCategory(category) {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT id, question, category, owner_id
    FROM questions
    WHERE category = ${category}
    ORDER BY created_at ASC
  `;
}

async function findQuestionById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, question, category, owner_id
    FROM questions
    WHERE id = ${id}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function createQuestion({ question, category, ownerId }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO questions (id, question, category, owner_id)
    VALUES (${id}, ${question}, ${category}, ${ownerId})
    RETURNING id, question, category, owner_id
  `;
  await sql`
    UPDATE users
    SET question_count = question_count + 1
    WHERE id = ${ownerId}
  `;
  return rows[0];
}

async function findAnswersByQuestion(questionId) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT a.id, a.answer_txt, COALESCE(u.username, 'Anonymous') AS author
    FROM answers a
    LEFT JOIN users u ON a.author_id = u.id
    WHERE a.ref_question = ${questionId}
    ORDER BY a.created_at ASC
  `;
  return rows.map((row) => ({
    ans_txt: row.answer_txt,
    author: row.author,
  }));
}

async function createAnswer({ questionId, answerTxt, authorId }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO answers (id, ref_question, answer_txt, author_id)
    VALUES (${id}, ${questionId}, ${answerTxt}, ${authorId})
    RETURNING id, ref_question, answer_txt, author_id
  `;
  await sql`
    UPDATE users
    SET answer_count = answer_count + 1
    WHERE id = ${authorId}
  `;
  return rows[0];
}

module.exports = {
  getDatabaseUrl,
  ensureSchema,
  ping,
  findUserById,
  findUserByEmail,
  findUserByUsername,
  createUser,
  listUsers,
  findQuestionsByCategory,
  findQuestionById,
  createQuestion,
  findAnswersByQuestion,
  createAnswer,
};
