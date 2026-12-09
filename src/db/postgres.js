const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");
const {
  STARTER_HACKATHONS,
  STARTER_HACKATHON_TEAMS,
  STARTER_STARTUPS,
  STARTER_PROJECTS,
  STARTER_MENTORS,
  STARTER_BLOGS,
  STARTER_INTERVIEW_EXPERIENCES,
  STARTER_QUESTIONS,
  STARTER_GOV_JOBS,
  STARTER_DOMAIN_RESOURCES,
  STARTER_ABROAD_QUERIES,
  DEPARTMENTS_LIST,
  STARTER_COMMUNITY_POSTS,
  STARTER_COMMUNITY_USERS,
  STARTER_EVENTS,
  STARTER_NOTIFICATIONS,
} = require("./seedData");

function isMentorOrGuideRole(role) {
  return /(mentor|teacher|coach|guide|alumni|professor)/i.test(String(role || ""));
}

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

function generateId() {
  return crypto.randomBytes(12).toString("hex");
}

async function seedTableIfEmpty(sql, tableName, checkFn, insertFn) {
  const countRows = await checkFn(sql);
  const count = Number(countRows[0]?.count || 0);
  if (count === 0) {
    await insertFn(sql);
  }
}

/**
 * Lazily ensure all PostgreSQL tables and migrations exist once per cold start.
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

    // Profile & XP columns added safely for existing users table
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student'`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS college TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS grad_year TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS skills TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS github_url TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS linkedin_url TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS target_domain TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_visibility TEXT NOT NULL DEFAULT 'public'`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS study_abroad_country TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS focus_track TEXT NOT NULL DEFAULT 'all'`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0`;

    await sql`
      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        category TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'public',
        owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE questions ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public'`;
    await sql`CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category)`;

    await sql`
      CREATE TABLE IF NOT EXISTS answers (
        id TEXT PRIMARY KEY,
        ref_question TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        answer_txt TEXT NOT NULL,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE answers ADD COLUMN IF NOT EXISTS upvotes INTEGER NOT NULL DEFAULT 0`;
    await sql`CREATE INDEX IF NOT EXISTS idx_answers_ref_question ON answers(ref_question)`;

    await sql`
      CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Anonymous',
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id)`;

    await sql`
      CREATE TABLE IF NOT EXISTS hackathons (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        organizer TEXT NOT NULL DEFAULT '',
        mode TEXT NOT NULL DEFAULT 'Online · Global',
        domain TEXT NOT NULL DEFAULT 'Open Innovation',
        prize TEXT NOT NULL DEFAULT '',
        deadline TEXT NOT NULL DEFAULT '',
        event_date TEXT NOT NULL DEFAULT '',
        link TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS hackathon_teams (
        id TEXT PRIMARY KEY,
        hackathon_title TEXT NOT NULL,
        role_needed TEXT NOT NULL,
        my_skills TEXT NOT NULL DEFAULT '',
        timezone TEXT NOT NULL DEFAULT 'Flexible',
        contact TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Student Builder',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS team_join_requests (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES hackathon_teams(id) ON DELETE CASCADE,
        requester_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        requester_name TEXT NOT NULL,
        skills TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(team_id, requester_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS startups (
        id TEXT PRIMARY KEY,
        company TEXT NOT NULL,
        stage TEXT NOT NULL DEFAULT 'Early Stage',
        role_title TEXT NOT NULL,
        role_type TEXT NOT NULL DEFAULT 'Internship · Remote',
        compensation TEXT NOT NULL DEFAULT '',
        skills TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT 'Remote',
        apply_url TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Founder',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS startup_applications (
        id TEXT PRIMARY KEY,
        startup_id TEXT NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
        applicant_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        applicant_name TEXT NOT NULL,
        applicant_email TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        portfolio_url TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(startup_id, applicant_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        stack TEXT NOT NULL DEFAULT '',
        looking_for TEXT NOT NULL DEFAULT '',
        repo_url TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Student Builder',
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS mentors (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        mentor_role TEXT NOT NULL DEFAULT 'Mentor',
        headline TEXT NOT NULL,
        domain_group TEXT NOT NULL DEFAULT 'Technical',
        domain TEXT NOT NULL DEFAULT 'Placements & System Design',
        state TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'India',
        affiliation TEXT NOT NULL DEFAULT '',
        service_type TEXT NOT NULL DEFAULT 'Free',
        price_label TEXT NOT NULL DEFAULT 'Free · 1st Session Free',
        first_session_free BOOLEAN NOT NULL DEFAULT true,
        availability TEXT NOT NULL DEFAULT '',
        topics TEXT NOT NULL DEFAULT '',
        linkedin_url TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS mentor_role TEXT NOT NULL DEFAULT 'Mentor'`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS domain_group TEXT NOT NULL DEFAULT 'Technical'`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'India'`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS service_type TEXT NOT NULL DEFAULT 'Free'`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS price_label TEXT NOT NULL DEFAULT 'Free · 1st Session Free'`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS first_session_free BOOLEAN NOT NULL DEFAULT true`;
    await sql`ALTER TABLE mentors ADD COLUMN IF NOT EXISTS linkedin_url TEXT NOT NULL DEFAULT ''`;

    await sql`
      CREATE TABLE IF NOT EXISTS mentorship_requests (
        id TEXT PRIMARY KEY,
        mentor_id TEXT NOT NULL REFERENCES mentors(id) ON DELETE CASCADE,
        student_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        student_name TEXT NOT NULL,
        topic TEXT NOT NULL,
        message TEXT NOT NULL DEFAULT '',
        is_free_trial BOOLEAN NOT NULL DEFAULT true,
        session_fee_label TEXT NOT NULL DEFAULT 'First Session FREE (₹0 / $0)',
        status TEXT NOT NULL DEFAULT 'Pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE mentorship_requests ADD COLUMN IF NOT EXISTS is_free_trial BOOLEAN NOT NULL DEFAULT true`;
    await sql`ALTER TABLE mentorship_requests ADD COLUMN IF NOT EXISTS session_fee_label TEXT NOT NULL DEFAULT 'First Session FREE (₹0 / $0)'`;

    await sql`
      CREATE TABLE IF NOT EXISTS blogs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Tech Deep Dive',
        read_time TEXT NOT NULL DEFAULT '4 min read',
        tags TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Community Writer',
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS interview_experiences (
        id TEXT PRIMARY KEY,
        company TEXT NOT NULL,
        role TEXT NOT NULL,
        difficulty TEXT NOT NULL DEFAULT 'Medium',
        outcome TEXT NOT NULL DEFAULT 'Selected',
        rounds TEXT NOT NULL DEFAULT '',
        tips TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Candidate',
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS roadmap_progress (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        step_id TEXT NOT NULL,
        completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, step_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS bookmarks (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL,
        item_id TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, item_type, item_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS upvotes_log (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL,
        item_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, item_type, item_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id TEXT PRIMARY KEY,
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // Idempotent starter seed when tables are empty
    await seedTableIfEmpty(
      sql,
      "hackathons",
      (s) => s`SELECT COUNT(*) AS count FROM hackathons`,
      async (s) => {
        for (const h of STARTER_HACKATHONS) {
          await s`
            INSERT INTO hackathons (id, title, organizer, mode, domain, prize, deadline, event_date, link, description)
            VALUES (${h.id}, ${h.title}, ${h.organizer}, ${h.mode}, ${h.domain}, ${h.prize}, ${h.deadline}, ${h.event_date}, ${h.link}, ${h.description})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    await seedTableIfEmpty(
      sql,
      "hackathon_teams",
      (s) => s`SELECT COUNT(*) AS count FROM hackathon_teams`,
      async (s) => {
        for (const t of STARTER_HACKATHON_TEAMS) {
          await s`
            INSERT INTO hackathon_teams (id, hackathon_title, role_needed, my_skills, timezone, contact, notes, author_name)
            VALUES (${t.id}, ${t.hackathon_title}, ${t.role_needed}, ${t.my_skills}, ${t.timezone}, ${t.contact}, ${t.notes}, ${t.author_name})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    await seedTableIfEmpty(
      sql,
      "startups",
      (s) => s`SELECT COUNT(*) AS count FROM startups`,
      async (s) => {
        for (const st of STARTER_STARTUPS) {
          await s`
            INSERT INTO startups (id, company, stage, role_title, role_type, compensation, skills, location, apply_url, description, author_name)
            VALUES (${st.id}, ${st.company}, ${st.stage}, ${st.role_title}, ${st.role_type}, ${st.compensation}, ${st.skills}, ${st.location}, ${st.apply_url}, ${st.description}, ${st.author_name})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    await seedTableIfEmpty(
      sql,
      "projects",
      (s) => s`SELECT COUNT(*) AS count FROM projects`,
      async (s) => {
        for (const p of STARTER_PROJECTS) {
          await s`
            INSERT INTO projects (id, title, stack, looking_for, repo_url, summary, author_name, upvotes)
            VALUES (${p.id}, ${p.title}, ${p.stack}, ${p.looking_for}, ${p.repo_url}, ${p.summary}, ${p.author_name}, ${p.upvotes})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    for (const m of STARTER_MENTORS) {
      await sql`
        INSERT INTO mentors (id, name, mentor_role, headline, domain_group, domain, state, city, country, affiliation, service_type, price_label, first_session_free, availability, topics, linkedin_url, bio)
        VALUES (${m.id}, ${m.name}, ${m.mentor_role}, ${m.headline}, ${m.domain_group}, ${m.domain}, ${m.state}, ${m.city}, ${m.country}, ${m.affiliation}, ${m.service_type}, ${m.price_label}, ${m.first_session_free}, ${m.availability}, ${m.topics}, ${m.linkedin_url}, ${m.bio})
        ON CONFLICT (id) DO UPDATE SET
          mentor_role = EXCLUDED.mentor_role,
          domain_group = EXCLUDED.domain_group,
          state = EXCLUDED.state,
          city = EXCLUDED.city,
          country = EXCLUDED.country,
          service_type = EXCLUDED.service_type,
          price_label = EXCLUDED.price_label,
          first_session_free = EXCLUDED.first_session_free,
          linkedin_url = EXCLUDED.linkedin_url
        WHERE mentors.state = ''
      `;
    }

    await seedTableIfEmpty(
      sql,
      "blogs",
      (s) => s`SELECT COUNT(*) AS count FROM blogs`,
      async (s) => {
        for (const b of STARTER_BLOGS) {
          await s`
            INSERT INTO blogs (id, title, category, read_time, tags, summary, content, author_name, upvotes)
            VALUES (${b.id}, ${b.title}, ${b.category}, ${b.read_time}, ${b.tags}, ${b.summary}, ${b.content}, ${b.author_name}, ${b.upvotes})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    await seedTableIfEmpty(
      sql,
      "interview_experiences",
      (s) => s`SELECT COUNT(*) AS count FROM interview_experiences`,
      async (s) => {
        for (const exp of STARTER_INTERVIEW_EXPERIENCES) {
          await s`
            INSERT INTO interview_experiences (id, company, role, difficulty, outcome, rounds, tips, author_name, upvotes)
            VALUES (${exp.id}, ${exp.company}, ${exp.role}, ${exp.difficulty}, ${exp.outcome}, ${exp.rounds}, ${exp.tips}, ${exp.author_name}, ${exp.upvotes})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    for (const q of STARTER_QUESTIONS) {
      await sql`
        INSERT INTO questions (id, question, category)
        VALUES (${q.id}, ${q.question}, ${q.category})
        ON CONFLICT (id) DO NOTHING
      `;
    }

    await sql`
      CREATE TABLE IF NOT EXISTS gov_jobs (
        id TEXT PRIMARY KEY,
        country TEXT NOT NULL,
        agency TEXT NOT NULL,
        role_title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Engineering & IT',
        eligibility TEXT NOT NULL DEFAULT '',
        cycle TEXT NOT NULL DEFAULT '',
        official_url TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await seedTableIfEmpty(
      sql,
      "gov_jobs",
      (s) => s`SELECT COUNT(*) AS count FROM gov_jobs`,
      async (s) => {
        for (const g of STARTER_GOV_JOBS) {
          await s`
            INSERT INTO gov_jobs (id, country, agency, role_title, category, eligibility, cycle, official_url, summary)
            VALUES (${g.id}, ${g.country}, ${g.agency}, ${g.role_title}, ${g.category}, ${g.eligibility}, ${g.cycle}, ${g.official_url}, ${g.summary})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    await sql`
      CREATE TABLE IF NOT EXISTS domain_resources (
        id TEXT PRIMARY KEY,
        domain_group TEXT NOT NULL DEFAULT 'Technical',
        domain TEXT NOT NULL,
        resource_type TEXT NOT NULL DEFAULT 'YouTube',
        is_paid BOOLEAN NOT NULL DEFAULT false,
        price_label TEXT NOT NULL DEFAULT 'Free',
        title TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT '',
        level TEXT NOT NULL DEFAULT 'Beginner → Hero',
        url TEXT NOT NULL,
        video_id TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE domain_resources ADD COLUMN IF NOT EXISTS domain_group TEXT NOT NULL DEFAULT 'Technical'`;
    await sql`ALTER TABLE domain_resources ADD COLUMN IF NOT EXISTS video_id TEXT NOT NULL DEFAULT ''`;

    for (const r of STARTER_DOMAIN_RESOURCES) {
      await sql`
        INSERT INTO domain_resources (id, domain_group, domain, resource_type, is_paid, price_label, title, provider, level, url, video_id, description, upvotes)
        VALUES (${r.id}, ${r.domain_group || "Technical"}, ${r.domain}, ${r.resource_type}, ${r.is_paid}, ${r.price_label}, ${r.title}, ${r.provider}, ${r.level}, ${r.url}, ${r.video_id || ""}, ${r.description}, ${r.upvotes})
        ON CONFLICT (id) DO UPDATE
        SET domain_group = EXCLUDED.domain_group,
            domain = EXCLUDED.domain,
            resource_type = EXCLUDED.resource_type,
            is_paid = EXCLUDED.is_paid,
            price_label = EXCLUDED.price_label,
            level = EXCLUDED.level,
            description = EXCLUDED.description,
            url = EXCLUDED.url,
            video_id = EXCLUDED.video_id,
            title = EXCLUDED.title,
            provider = EXCLUDED.provider
      `;
    }

    // Normalize legacy domain labels so every LEARNING_DOMAINS dropdown option returns complete study material
    await sql`UPDATE domain_resources SET domain = 'UI/UX & Product Design' WHERE domain = 'UI/UX & Product'`;
    await sql`UPDATE domain_resources SET domain = 'Accounting, CA / CS / CFA & Banking' WHERE domain = 'Accounting, CA / CFA & Banking'`;
    await sql`UPDATE domain_resources SET domain = 'Civil Services (UPSC & State PSC)' WHERE domain = 'Civil Services & Gov Exams'`;
    await sql`UPDATE domain_resources SET domain = 'Research & PhD Scholars' WHERE domain = 'Research & Higher Studies'`;
    await sql`UPDATE domain_resources SET domain_group = 'Financial & Business' WHERE domain_group = 'Financial'`;

    const LEGACY_YOUTUBE_BACKFILL = [
      ["res_dsa_yt2", "J19Ye-l1oJ8"],
      ["res_ai_yt2", "aircAruvnKk"],
      ["res_res_yt", "ZA-tUyM_y7s"],
      ["res_sec_yt", "yFC8pb2TPdc"],
      ["res_app_yt", "dzUc9vrsldM"],
    ];
    for (const [legacyId, vid] of LEGACY_YOUTUBE_BACKFILL) {
      await sql`
        UPDATE domain_resources
        SET video_id = ${vid},
            url = ${`https://www.youtube.com/watch?v=${vid}`}
        WHERE id = ${legacyId}
      `;
    }

    for (const g of STARTER_GOV_JOBS) {
      await sql`
        INSERT INTO gov_jobs (id, country, agency, role_title, category, eligibility, cycle, official_url, summary)
        VALUES (${g.id}, ${g.country}, ${g.agency}, ${g.role_title}, ${g.category}, ${g.eligibility}, ${g.cycle}, ${g.official_url}, ${g.summary})
        ON CONFLICT (id) DO UPDATE SET official_url = EXCLUDED.official_url
      `;
    }

    for (const s of STARTER_STARTUPS) {
      await sql`
        UPDATE startups SET apply_url = ${s.apply_url}
        WHERE id = ${s.id} AND apply_url LIKE '%.example.com%'
      `;
    }

    for (const m of STARTER_MENTORS) {
      await sql`
        INSERT INTO mentors (id, name, mentor_role, headline, domain_group, domain, state, city, country, affiliation, service_type, price_label, first_session_free, availability, topics, linkedin_url, bio)
        VALUES (${m.id}, ${m.name}, ${m.mentor_role}, ${m.headline}, ${m.domain_group || "Technical"}, ${m.domain}, ${m.state || ""}, ${m.city || ""}, ${m.country || "India"}, ${m.affiliation}, ${m.service_type || "Free"}, ${m.price_label || "Free · 1st Session Free"}, ${m.first_session_free !== false}, ${m.availability}, ${m.topics}, ${m.linkedin_url || ""}, ${m.bio})
        ON CONFLICT (id) DO NOTHING
      `;
      await sql`
        UPDATE mentors SET linkedin_url = ${m.linkedin_url}
        WHERE id = ${m.id} AND linkedin_url = 'https://www.linkedin.com/'
      `;
    }

    for (const u of STARTER_COMMUNITY_USERS) {
      await sql`
        INSERT INTO users (
          id, username, email, password, role, college, country, state, city,
          grad_year, skills, bio, linkedin_url, target_domain, profile_visibility, study_abroad_country, xp
        )
        VALUES (
          ${u.id},
          ${u.name},
          ${u.email},
          '!seed_profile_no_login!',
          ${u.role},
          ${u.department},
          ${u.country},
          ${u.state},
          ${u.city},
          ${u.year},
          ${u.skills},
          ${u.bio},
          ${u.linkedin_url},
          ${u.target_domain},
          ${u.profile_visibility || "public"},
          ${u.study_abroad_country || ""},
          45
        )
        ON CONFLICT (id) DO UPDATE
        SET study_abroad_country = EXCLUDED.study_abroad_country,
            profile_visibility = EXCLUDED.profile_visibility,
            linkedin_url = EXCLUDED.linkedin_url
      `;
    }

    await sql`
      CREATE TABLE IF NOT EXISTS private_messages (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        is_read BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_pm_pair ON private_messages(sender_id, receiver_id, created_at)`;

    // Study Abroad Queries & Answers
    await sql`
      CREATE TABLE IF NOT EXISTS abroad_queries (
        id TEXT PRIMARY KEY,
        country TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT 'Admissions & Visa',
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'public',
        owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Student',
        status TEXT NOT NULL DEFAULT 'Open',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_abroad_queries_country ON abroad_queries(country)`;

    await sql`
      CREATE TABLE IF NOT EXISTS abroad_answers (
        id TEXT PRIMARY KEY,
        query_id TEXT NOT NULL REFERENCES abroad_queries(id) ON DELETE CASCADE,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Community Peer',
        body TEXT NOT NULL,
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_abroad_answers_qid ON abroad_answers(query_id)`;

    await seedTableIfEmpty(
      sql,
      "abroad_queries",
      (s) => s`SELECT COUNT(*) AS count FROM abroad_queries`,
      async (s) => {
        for (const q of STARTER_ABROAD_QUERIES) {
          await s`
            INSERT INTO abroad_queries (id, country, topic, title, body, visibility, author_name, status)
            VALUES (${q.id}, ${q.country}, ${q.topic}, ${q.title}, ${q.body}, ${q.visibility || "public"}, ${q.author_name}, ${q.status || "Open"})
            ON CONFLICT (id) DO NOTHING
          `;
          for (const a of q.answers || []) {
            await s`
              INSERT INTO abroad_answers (id, query_id, author_name, body, upvotes)
              VALUES (${a.id}, ${q.id}, ${a.author_name}, ${a.body}, 5)
              ON CONFLICT (id) DO NOTHING
            `;
          }
        }
      }
    );

    // Department & Campus Communities
    await sql`
      CREATE TABLE IF NOT EXISTS community_members (
        community_slug TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (community_slug, user_id)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS community_posts (
        id TEXT PRIMARY KEY,
        community_slug TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        post_type TEXT NOT NULL DEFAULT 'Discussion',
        visibility TEXT NOT NULL DEFAULT 'public',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Member',
        upvotes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_community_posts_slug ON community_posts(community_slug, created_at DESC)`;

    await seedTableIfEmpty(
      sql,
      "community_posts",
      (s) => s`SELECT COUNT(*) AS count FROM community_posts`,
      async (s) => {
        for (const p of STARTER_COMMUNITY_POSTS) {
          await s`
            INSERT INTO community_posts (id, community_slug, title, body, post_type, visibility, author_name, upvotes)
            VALUES (${p.id}, ${p.community_slug}, ${p.title}, ${p.body}, ${p.post_type}, ${p.visibility || "public"}, ${p.author_name}, ${p.upvotes || 0})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    // Events Organizing & RSVPs
    await sql`
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Tech Fest & Hackathon Workshop',
        organizer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        organizer_name TEXT NOT NULL DEFAULT 'Student Organizer',
        mode TEXT NOT NULL DEFAULT 'Hybrid',
        state TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        event_date TEXT NOT NULL DEFAULT '',
        time_slot TEXT NOT NULL DEFAULT '',
        capacity INTEGER NOT NULL DEFAULT 100,
        rsvp_count INTEGER NOT NULL DEFAULT 0,
        external_link TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_events_city ON events(state, city)`;

    await sql`
      CREATE TABLE IF NOT EXISTS event_rsvps (
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (event_id, user_id)
      )
    `;

    await seedTableIfEmpty(
      sql,
      "events",
      (s) => s`SELECT COUNT(*) AS count FROM events`,
      async (s) => {
        for (const e of STARTER_EVENTS) {
          await s`
            INSERT INTO events (id, title, category, organizer_name, mode, state, city, event_date, time_slot, capacity, rsvp_count, external_link, description)
            VALUES (${e.id}, ${e.title}, ${e.category}, ${e.organizer_name}, ${e.mode}, ${e.state}, ${e.city}, ${e.event_date}, ${e.time_slot}, ${e.capacity}, ${e.rsvp_count}, ${e.external_link || ""}, ${e.description})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    );

    // Competitive Exam Strategy & Resource Contributions
    await sql`
      CREATE TABLE IF NOT EXISTS exam_tips (
        id TEXT PRIMARY KEY,
        exam_id TEXT NOT NULL,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'Aspirant / Mentor',
        resource_title TEXT NOT NULL,
        resource_type TEXT NOT NULL DEFAULT 'Free',
        url TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_exam_tips_exam ON exam_tips(exam_id)`;

    // Private Wellness Mood & Reflection Check-ins
    await sql`
      CREATE TABLE IF NOT EXISTS wellness_checkins (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mood TEXT NOT NULL DEFAULT 'Balanced',
        energy_level INTEGER NOT NULL DEFAULT 3,
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_wellness_user ON wellness_checkins(user_id, created_at DESC)`;

    // Notifications & Regional Alerts Hub
    await sql`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL DEFAULT 'Exam Alert',
        region TEXT NOT NULL DEFAULT 'All India',
        stream TEXT NOT NULL DEFAULT 'All Streams',
        title TEXT NOT NULL,
        deadline TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        official_url TEXT NOT NULL DEFAULT '',
        source_type TEXT NOT NULL DEFAULT 'Official Portal',
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        author_name TEXT NOT NULL DEFAULT 'VishwaConnect Desk',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_notifications_cat ON notifications(category, region)`;

    for (const n of STARTER_NOTIFICATIONS) {
      await sql`
        INSERT INTO notifications (id, category, region, stream, title, deadline, summary, official_url, source_type, author_name)
        VALUES (${n.id}, ${n.category}, ${n.region}, ${n.stream}, ${n.title}, ${n.deadline}, ${n.summary}, ${n.official_url}, ${n.source_type || "Official Portal"}, ${n.author_name || "VishwaConnect Desk"})
        ON CONFLICT (id) DO UPDATE
        SET official_url = EXCLUDED.official_url,
            region = EXCLUDED.region,
            summary = EXCLUDED.summary
      `;
    }

    // Gemini AI Response Cache
    await sql`
      CREATE TABLE IF NOT EXISTS ai_cache (
        cache_key TEXT PRIMARY KEY,
        topic TEXT NOT NULL DEFAULT 'study-guide',
        reply TEXT NOT NULL,
        citations_json TEXT NOT NULL DEFAULT '[]',
        model_used TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // All-Department Practice Progress & Self-Study Tracker
    await sql`
      CREATE TABLE IF NOT EXISTS practice_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        problem_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        note TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, problem_id)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_practice_user ON practice_progress(user_id)`;
  })().catch((err) => {
    schemaReadyPromise = null;
    schemaReadyForUrl = null;
    throw err;
  });

  return schemaReadyPromise;
}

async function ping() {
  await ensureSchema();
  const sql = getSql();
  await sql`SELECT 1`;
  return true;
}

async function getEcosystemStats() {
  await ensureSchema();
  const sql = getSql();
  const [q, h, s, m, b, u] = await Promise.all([
    sql`SELECT COUNT(*) AS c FROM questions`,
    sql`SELECT COUNT(*) AS c FROM hackathons`,
    sql`SELECT COUNT(*) AS c FROM startups`,
    sql`SELECT COUNT(*) AS c FROM mentors`,
    sql`SELECT COUNT(*) AS c FROM blogs`,
    sql`SELECT COUNT(*) AS c FROM users`,
  ]);
  return {
    questions: Number(q[0]?.c || 0),
    hackathons: Number(h[0]?.c || 0),
    startups: Number(s[0]?.c || 0),
    mentors: Number(m[0]?.c || 0),
    blogs: Number(b[0]?.c || 0),
    members: Number(u[0]?.c || 0),
    communities: DEPARTMENTS_LIST.length,
  };
}

// Users & Profiles
async function findUserById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, username, email, password, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, profile_visibility, study_abroad_country, COALESCE(focus_track, 'all') AS focus_track, question_count, answer_count, xp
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
    SELECT id, username, email, password, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, profile_visibility, study_abroad_country, COALESCE(focus_track, 'all') AS focus_track, question_count, answer_count, xp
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
    SELECT id, username, email, password, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, profile_visibility, study_abroad_country, COALESCE(focus_track, 'all') AS focus_track, question_count, answer_count, xp
    FROM users
    WHERE username = ${username}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function createUser({
  username,
  email,
  passwordHash,
  role = "student",
  college = "",
  country = "",
  state = "",
  city = "",
  gradYear = "",
  skills = "",
  linkedinUrl = "",
  targetDomain = "",
  profileVisibility = "public",
  studyAbroadCountry = "",
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeVisibility = profileVisibility === "private" ? "private" : "public";
  const rows = await sql`
    INSERT INTO users (id, username, email, password, role, college, country, state, city, grad_year, skills, linkedin_url, target_domain, profile_visibility, study_abroad_country, question_count, answer_count, xp)
    VALUES (${id}, ${username}, ${email.toLowerCase()}, ${passwordHash}, ${role}, ${college}, ${country}, ${state}, ${city}, ${gradYear}, ${skills}, ${linkedinUrl}, ${targetDomain}, ${safeVisibility}, ${studyAbroadCountry}, 0, 0, 10)
    RETURNING id, username, email, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, profile_visibility, study_abroad_country, question_count, answer_count, xp
  `;
  return rows[0];
}

async function updateUserProfile(
  id,
  {
    role,
    college,
    country,
    state = "",
    city = "",
    gradYear,
    skills,
    bio,
    githubUrl,
    linkedinUrl,
    targetDomain = "",
    profileVisibility = "public",
    studyAbroadCountry = "",
  }
) {
  await ensureSchema();
  const sql = getSql();
  const safeVisibility = profileVisibility === "private" ? "private" : "public";
  const rows = await sql`
    UPDATE users
    SET role = ${role},
        college = ${college},
        country = ${country},
        state = ${state},
        city = ${city},
        grad_year = ${gradYear},
        skills = ${skills},
        bio = ${bio},
        github_url = ${githubUrl},
        linkedin_url = ${linkedinUrl},
        target_domain = ${targetDomain},
        profile_visibility = ${safeVisibility},
        study_abroad_country = ${studyAbroadCountry}
    WHERE id = ${id}
    RETURNING id, username, email, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, profile_visibility, study_abroad_country, question_count, answer_count, xp
  `;
  return rows[0] || null;
}

async function listUsers() {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT id, username, role, college, country, state, city, skills, linkedin_url, target_domain, profile_visibility, study_abroad_country, question_count, answer_count, xp
    FROM users
  `;
}

// Questions & Answers + Comments
async function findQuestionsByCategory(category, viewer = null) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT q.id, q.question, q.category, COALESCE(q.visibility, 'public') AS visibility, q.owner_id, q.created_at,
           COALESCE(u.username, 'Community') AS author_name,
           (SELECT COUNT(*) FROM answers a WHERE a.ref_question = q.id) AS answer_count
    FROM questions q
    LEFT JOIN users u ON q.owner_id = u.id
    WHERE q.category = ${category}
    ORDER BY q.created_at DESC
  `;
  const viewerId = viewer?.id || "";
  const isMentor = isMentorOrGuideRole(viewer?.role);
  return rows.filter(
    (q) =>
      q.visibility !== "private" ||
      (viewerId && (q.owner_id === viewerId || isMentor))
  );
}

async function findQuestionById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT q.id, q.question, q.category, COALESCE(q.visibility, 'public') AS visibility, q.owner_id, q.created_at,
           COALESCE(u.username, 'Community') AS author_name
    FROM questions q
    LEFT JOIN users u ON q.owner_id = u.id
    WHERE q.id = ${id}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function createQuestion({ question, category, ownerId, visibility = "public" }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeVisibility = visibility === "private" ? "private" : "public";
  const rows = await sql`
    INSERT INTO questions (id, question, category, visibility, owner_id)
    VALUES (${id}, ${question}, ${category}, ${safeVisibility}, ${ownerId})
    RETURNING id, question, category, visibility, owner_id
  `;
  await sql`
    UPDATE users
    SET question_count = question_count + 1, xp = xp + 10
    WHERE id = ${ownerId}
  `;
  return rows[0];
}

async function findAnswersByQuestion(questionId) {
  await ensureSchema();
  const sql = getSql();
  const [answerRows, commentRows] = await Promise.all([
    sql`
      SELECT a.id, a.answer_txt, a.upvotes, a.created_at, a.author_id,
             COALESCE(u.username, 'Anonymous') AS author,
             COALESCE(NULLIF(u.college, ''), 'Global Student Community') AS author_affiliation
      FROM answers a
      LEFT JOIN users u ON a.author_id = u.id
      WHERE a.ref_question = ${questionId}
      ORDER BY a.upvotes DESC, a.created_at ASC
    `,
    sql`
      SELECT c.id, c.target_id, c.author_name, c.body, c.created_at
      FROM comments c
      WHERE c.target_type = 'answer'
        AND c.target_id IN (SELECT id FROM answers WHERE ref_question = ${questionId})
      ORDER BY c.created_at ASC
    `,
  ]);

  const commentsByAnswer = new Map();
  for (const c of commentRows) {
    if (!commentsByAnswer.has(c.target_id)) {
      commentsByAnswer.set(c.target_id, []);
    }
    commentsByAnswer.get(c.target_id).push(c);
  }

  return answerRows.map((row) => {
    const comments = commentsByAnswer.get(row.id) || [];
    return {
      id: row.id,
      ans_txt: row.answer_txt,
      author: row.author,
      author_id: row.author_id || "",
      author_affiliation: row.author_affiliation,
      upvotes: Number(row.upvotes || 0),
      comments,
      comment_count: comments.length,
    };
  });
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
    SET answer_count = answer_count + 1, xp = xp + 15
    WHERE id = ${authorId}
  `;
  return rows[0];
}

async function listComments(targetType, targetId) {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT id, target_type, target_id, author_id, author_name, body, created_at
    FROM comments
    WHERE target_type = ${targetType} AND target_id = ${targetId}
    ORDER BY created_at ASC
  `;
}

async function createComment({ targetType, targetId, authorId, authorName, body }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO comments (id, target_type, target_id, author_id, author_name, body)
    VALUES (${id}, ${targetType}, ${targetId}, ${authorId}, ${authorName}, ${body})
    RETURNING id, target_type, target_id, author_id, author_name, body, created_at
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 5 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Hackathons & Partner Finder
async function listHackathons({ domain = "", search = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, title, organizer, mode, domain, prize, deadline, event_date, link, description, author_id, created_at
    FROM hackathons
    ORDER BY created_at DESC
  `;
  return rows.filter((h) => {
    const matchDomain =
      !domain || domain === "All" || h.domain.toLowerCase().includes(domain.toLowerCase());
    const matchSearch =
      !search ||
      `${h.title} ${h.organizer} ${h.domain} ${h.description}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchDomain && matchSearch;
  });
}

async function createHackathon({
  title,
  organizer,
  mode,
  domain,
  prize,
  deadline,
  eventDate,
  link,
  description,
  authorId,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO hackathons (id, title, organizer, mode, domain, prize, deadline, event_date, link, description, author_id)
    VALUES (${id}, ${title}, ${organizer}, ${mode}, ${domain}, ${prize}, ${deadline}, ${eventDate}, ${link}, ${description}, ${authorId})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 10 WHERE id = ${authorId}`;
  }
  return rows[0];
}

async function listHackathonTeams({ skill = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT t.id, t.hackathon_title, t.role_needed, t.my_skills, t.timezone, t.contact, t.notes, t.author_id, t.author_name, t.created_at,
           (SELECT COUNT(*) FROM team_join_requests r WHERE r.team_id = t.id) AS join_requests_count
    FROM hackathon_teams t
    ORDER BY t.created_at DESC
  `;
  if (!skill) return rows;
  const needle = skill.toLowerCase();
  return rows.filter((t) =>
    `${t.hackathon_title} ${t.role_needed} ${t.my_skills} ${t.notes}`
      .toLowerCase()
      .includes(needle)
  );
}

async function createHackathonTeam({
  hackathonTitle,
  roleNeeded,
  mySkills,
  timezone,
  contact,
  notes,
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO hackathon_teams (id, hackathon_title, role_needed, my_skills, timezone, contact, notes, author_id, author_name)
    VALUES (${id}, ${hackathonTitle}, ${roleNeeded}, ${mySkills}, ${timezone}, ${contact}, ${notes}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 10 WHERE id = ${authorId}`;
  }
  return rows[0];
}

async function createTeamJoinRequest({ teamId, requesterId, requesterName, skills, message }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO team_join_requests (id, team_id, requester_id, requester_name, skills, message)
    VALUES (${id}, ${teamId}, ${requesterId}, ${requesterName}, ${skills}, ${message})
    ON CONFLICT (team_id, requester_id) DO UPDATE
      SET skills = EXCLUDED.skills, message = EXCLUDED.message
    RETURNING *
  `;
  return rows[0];
}

// Startups & Projects
async function listStartups({ search = "", roleType = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT s.*,
           (SELECT COUNT(*) FROM startup_applications a WHERE a.startup_id = s.id) AS applicants_count
    FROM startups s
    ORDER BY s.created_at DESC
  `;
  return rows.filter((s) => {
    const matchType =
      !roleType || roleType === "All" || s.role_type.toLowerCase().includes(roleType.toLowerCase());
    const matchSearch =
      !search ||
      `${s.company} ${s.role_title} ${s.skills} ${s.description}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchType && matchSearch;
  });
}

async function createStartup({
  company,
  stage,
  roleTitle,
  roleType,
  compensation,
  skills,
  location,
  applyUrl,
  description,
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO startups (id, company, stage, role_title, role_type, compensation, skills, location, apply_url, description, author_id, author_name)
    VALUES (${id}, ${company}, ${stage}, ${roleTitle}, ${roleType}, ${compensation}, ${skills}, ${location}, ${applyUrl}, ${description}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

async function createStartupApplication({
  startupId,
  applicantId,
  applicantName,
  applicantEmail,
  note,
  portfolioUrl,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO startup_applications (id, startup_id, applicant_id, applicant_name, applicant_email, note, portfolio_url)
    VALUES (${id}, ${startupId}, ${applicantId}, ${applicantName}, ${applicantEmail}, ${note}, ${portfolioUrl})
    ON CONFLICT (startup_id, applicant_id) DO UPDATE
      SET note = EXCLUDED.note, portfolio_url = EXCLUDED.portfolio_url
    RETURNING *
  `;
  return rows[0];
}

async function listProjects({ search = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM projects ORDER BY upvotes DESC, created_at DESC
  `;
  if (!search) return rows;
  const q = search.toLowerCase();
  return rows.filter((p) =>
    `${p.title} ${p.stack} ${p.looking_for} ${p.summary}`.toLowerCase().includes(q)
  );
}

async function createProject({
  title,
  stack,
  lookingFor,
  repoUrl,
  summary,
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO projects (id, title, stack, looking_for, repo_url, summary, author_id, author_name)
    VALUES (${id}, ${title}, ${stack}, ${lookingFor}, ${repoUrl}, ${summary}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 20 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Mentors & Research Guides
async function findMentorById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`SELECT * FROM mentors WHERE id = ${id} LIMIT 1`;
  return rows[0] || null;
}

async function findHackathonTeamById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`SELECT * FROM hackathon_teams WHERE id = ${id} LIMIT 1`;
  return rows[0] || null;
}

async function findStartupById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`SELECT * FROM startups WHERE id = ${id} LIMIT 1`;
  return rows[0] || null;
}

async function findAnswerById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`SELECT * FROM answers WHERE id = ${id} LIMIT 1`;
  return rows[0] || null;
}

async function getStudentBookedMentorIds(studentId) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT DISTINCT mentor_id FROM mentorship_requests WHERE student_id = ${studentId}
  `;
  return rows.map((r) => r.mentor_id);
}

async function listMentors({
  domainGroup = "",
  domain = "",
  state = "",
  city = "",
  serviceType = "",
  search = "",
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM mentors ORDER BY created_at DESC
  `;
  return rows.filter((m) => {
    const matchGroup =
      !domainGroup ||
      domainGroup === "All" ||
      (m.domain_group || "").toLowerCase() === domainGroup.toLowerCase();
    const matchDomain =
      !domain ||
      domain === "All" ||
      `${m.domain} ${m.topics}`.toLowerCase().includes(domain.toLowerCase());
    const matchState =
      !state ||
      state === "All" ||
      (m.state || "").toLowerCase() === state.toLowerCase();
    const matchCity =
      !city ||
      city === "All" ||
      (m.city || "").toLowerCase() === city.toLowerCase();
    const matchService =
      !serviceType ||
      serviceType === "All" ||
      (m.service_type || "Free").toLowerCase() === serviceType.toLowerCase();
    const matchSearch =
      !search ||
      `${m.name} ${m.mentor_role} ${m.headline} ${m.domain_group} ${m.domain} ${m.city} ${m.state} ${m.topics} ${m.bio}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return (
      matchGroup &&
      matchDomain &&
      matchState &&
      matchCity &&
      matchService &&
      matchSearch
    );
  });
}

async function createMentor({
  userId,
  name,
  mentorRole = "Mentor",
  headline,
  domainGroup = "Technical",
  domain,
  state = "",
  city = "",
  country = "India",
  affiliation,
  serviceType = "Free",
  priceLabel = "Free · 1st Session Free",
  availability,
  topics,
  linkedinUrl = "",
  bio,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const normalizedService = serviceType === "Paid" ? "Paid" : "Free";
  const computedPrice =
    normalizedService === "Paid"
      ? `${priceLabel || "Paid"} (1st Session FREE)`
      : "Free · 1st Session Free";
  const rows = await sql`
    INSERT INTO mentors (id, user_id, name, mentor_role, headline, domain_group, domain, state, city, country, affiliation, service_type, price_label, first_session_free, availability, topics, linkedin_url, bio)
    VALUES (${id}, ${userId}, ${name}, ${mentorRole}, ${headline}, ${domainGroup}, ${domain}, ${state}, ${city}, ${country}, ${affiliation}, ${normalizedService}, ${computedPrice}, true, ${availability}, ${topics}, ${linkedinUrl}, ${bio})
    RETURNING *
  `;
  if (userId) {
    await sql`UPDATE users SET xp = xp + 20 WHERE id = ${userId}`;
  }
  return rows[0];
}

async function createMentorshipRequest({
  mentorId,
  studentId,
  studentName,
  topic,
  message,
}) {
  await ensureSchema();
  const sql = getSql();
  const mentor = await findMentorById(mentorId);
  if (!mentor) {
    const err = new Error("Mentor not found");
    err.status = 404;
    throw err;
  }

  const prev = await sql`
    SELECT COUNT(*) AS c
    FROM mentorship_requests
    WHERE student_id = ${studentId} AND mentor_id = ${mentorId}
  `;
  const isFirstSession = Number(prev[0]?.c || 0) === 0;
  const sessionFeeLabel = isFirstSession
    ? "First Session FREE (₹0 / $0)"
    : mentor.service_type === "Paid"
    ? mentor.price_label
    : "Free Session";

  const id = generateId();
  const rows = await sql`
    INSERT INTO mentorship_requests (id, mentor_id, student_id, student_name, topic, message, is_free_trial, session_fee_label)
    VALUES (${id}, ${mentorId}, ${studentId}, ${studentName}, ${topic}, ${message}, ${isFirstSession}, ${sessionFeeLabel})
    RETURNING *
  `;
  return rows[0];
}

// Learning Blogs
async function listBlogs({ category = "", search = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT b.*,
           (SELECT COUNT(*) FROM comments c WHERE c.target_type = 'blog' AND c.target_id = b.id) AS comment_count
    FROM blogs b
    ORDER BY b.created_at DESC
  `;
  return rows.filter((b) => {
    const matchCat =
      !category || category === "All" || b.category.toLowerCase() === category.toLowerCase();
    const matchSearch =
      !search ||
      `${b.title} ${b.tags} ${b.summary} ${b.author_name}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchCat && matchSearch;
  });
}

async function findBlogById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM blogs WHERE id = ${id} LIMIT 1
  `;
  return rows[0] || null;
}

async function createBlog({
  title,
  category,
  readTime,
  tags,
  summary,
  content,
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO blogs (id, title, category, read_time, tags, summary, content, author_id, author_name)
    VALUES (${id}, ${title}, ${category}, ${readTime}, ${tags}, ${summary}, ${content}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 25 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Interview Experiences & Roadmap Progress
async function listInterviewExperiences({ search = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM interview_experiences ORDER BY upvotes DESC, created_at DESC
  `;
  if (!search) return rows;
  const q = search.toLowerCase();
  return rows.filter((e) =>
    `${e.company} ${e.role} ${e.difficulty} ${e.rounds} ${e.tips}`.toLowerCase().includes(q)
  );
}

async function createInterviewExperience({
  company,
  role,
  difficulty,
  outcome,
  rounds,
  tips,
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO interview_experiences (id, company, role, difficulty, outcome, rounds, tips, author_id, author_name)
    VALUES (${id}, ${company}, ${role}, ${difficulty}, ${outcome}, ${rounds}, ${tips}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

async function getRoadmapProgress(userId) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT step_id FROM roadmap_progress WHERE user_id = ${userId}
  `;
  return rows.map((r) => r.step_id);
}

async function toggleRoadmapStep(userId, stepId) {
  await ensureSchema();
  const sql = getSql();
  const existing = await sql`
    SELECT step_id FROM roadmap_progress WHERE user_id = ${userId} AND step_id = ${stepId}
  `;
  if (existing.length > 0) {
    await sql`
      DELETE FROM roadmap_progress WHERE user_id = ${userId} AND step_id = ${stepId}
    `;
    return { completed: false };
  }
  await sql`
    INSERT INTO roadmap_progress (user_id, step_id) VALUES (${userId}, ${stepId})
  `;
  await sql`UPDATE users SET xp = xp + 5 WHERE id = ${userId}`;
  return { completed: true };
}

// Upvotes & Bookmarks & Dashboard
async function toggleUpvote(userId, itemType, itemId) {
  await ensureSchema();
  const sql = getSql();
  const existing = await sql`
    SELECT 1 FROM upvotes_log WHERE user_id = ${userId} AND item_type = ${itemType} AND item_id = ${itemId}
  `;
  const delta = existing.length > 0 ? -1 : 1;
  if (existing.length > 0) {
    await sql`
      DELETE FROM upvotes_log WHERE user_id = ${userId} AND item_type = ${itemType} AND item_id = ${itemId}
    `;
  } else {
    await sql`
      INSERT INTO upvotes_log (user_id, item_type, item_id) VALUES (${userId}, ${itemType}, ${itemId})
    `;
  }

  let newCount = 0;
  if (itemType === "answer") {
    const r = await sql`UPDATE answers SET upvotes = GREATEST(0, upvotes + ${delta}) WHERE id = ${itemId} RETURNING upvotes`;
    newCount = Number(r[0]?.upvotes || 0);
  } else if (itemType === "blog") {
    const r = await sql`UPDATE blogs SET upvotes = GREATEST(0, upvotes + ${delta}) WHERE id = ${itemId} RETURNING upvotes`;
    newCount = Number(r[0]?.upvotes || 0);
  } else if (itemType === "project") {
    const r = await sql`UPDATE projects SET upvotes = GREATEST(0, upvotes + ${delta}) WHERE id = ${itemId} RETURNING upvotes`;
    newCount = Number(r[0]?.upvotes || 0);
  } else if (itemType === "experience") {
    const r = await sql`UPDATE interview_experiences SET upvotes = GREATEST(0, upvotes + ${delta}) WHERE id = ${itemId} RETURNING upvotes`;
    newCount = Number(r[0]?.upvotes || 0);
  } else if (itemType === "resource") {
    const r = await sql`UPDATE domain_resources SET upvotes = GREATEST(0, upvotes + ${delta}) WHERE id = ${itemId} RETURNING upvotes`;
    newCount = Number(r[0]?.upvotes || 0);
  }

  return { upvoted: delta > 0, upvotes: newCount };
}

async function toggleBookmark(userId, itemType, itemId, title, url) {
  await ensureSchema();
  const sql = getSql();
  const existing = await sql`
    SELECT 1 FROM bookmarks WHERE user_id = ${userId} AND item_type = ${itemType} AND item_id = ${itemId}
  `;
  if (existing.length > 0) {
    await sql`
      DELETE FROM bookmarks WHERE user_id = ${userId} AND item_type = ${itemType} AND item_id = ${itemId}
    `;
    return { bookmarked: false };
  }
  await sql`
    INSERT INTO bookmarks (user_id, item_type, item_id, title, url)
    VALUES (${userId}, ${itemType}, ${itemId}, ${title}, ${url})
  `;
  return { bookmarked: true };
}

async function getUserDashboardData(userId) {
  await ensureSchema();
  const sql = getSql();
  const [
    bookmarks,
    mentorRequests,
    teamRequests,
    applications,
    completedSteps,
    rsvpedEvents,
    organizedEvents,
    joinedCommunities,
    wellnessCheckins,
    practiceProgress,
  ] = await Promise.all([
    sql`SELECT item_type, item_id, title, url, created_at FROM bookmarks WHERE user_id = ${userId} ORDER BY created_at DESC`,
    sql`
      SELECT mr.*, m.name AS mentor_name, m.domain AS mentor_domain
      FROM mentorship_requests mr
      JOIN mentors m ON mr.mentor_id = m.id
      WHERE mr.student_id = ${userId} OR m.user_id = ${userId}
      ORDER BY mr.created_at DESC
    `,
    sql`
      SELECT jr.*, t.hackathon_title, t.role_needed, t.author_name AS team_owner
      FROM team_join_requests jr
      JOIN hackathon_teams t ON jr.team_id = t.id
      WHERE jr.requester_id = ${userId} OR t.author_id = ${userId}
      ORDER BY jr.created_at DESC
    `,
    sql`
      SELECT sa.*, s.company, s.role_title
      FROM startup_applications sa
      JOIN startups s ON sa.startup_id = s.id
      WHERE sa.applicant_id = ${userId} OR s.author_id = ${userId}
      ORDER BY sa.created_at DESC
    `,
    getRoadmapProgress(userId),
    sql`
      SELECT e.*
      FROM event_rsvps er
      JOIN events e ON er.event_id = e.id
      WHERE er.user_id = ${userId}
      ORDER BY er.created_at DESC
    `,
    sql`SELECT * FROM events WHERE organizer_id = ${userId} ORDER BY created_at DESC`,
    sql`SELECT community_slug, joined_at FROM community_members WHERE user_id = ${userId}`,
    sql`SELECT id, mood, energy_level, note, created_at FROM wellness_checkins WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 8`,
    getPracticeProgress(userId),
  ]);

  return {
    bookmarks,
    mentorRequests,
    teamRequests,
    applications,
    completedSteps,
    rsvpedEvents,
    organizedEvents,
    joinedCommunities,
    wellnessCheckins,
    practiceProgress: practiceProgress || [],
  };
}

async function createContactMessage({
  firstName,
  lastName,
  email,
  phone,
  message,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO contact_messages (id, first_name, last_name, email, phone, message)
    VALUES (${id}, ${firstName}, ${lastName}, ${email}, ${phone}, ${message})
    RETURNING *
  `;
  return rows[0];
}

// Country-Wise Government Jobs
async function listGovJobs({ country = "", category = "", search = "" } = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM gov_jobs ORDER BY created_at DESC
  `;
  return rows.filter((g) => {
    const matchCountry =
      !country ||
      country === "All" ||
      g.country.toLowerCase() === country.toLowerCase();
    const matchCat =
      !category ||
      category === "All" ||
      g.category.toLowerCase().includes(category.toLowerCase());
    const matchSearch =
      !search ||
      `${g.country} ${g.agency} ${g.role_title} ${g.eligibility} ${g.summary}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchCountry && matchCat && matchSearch;
  });
}

async function createGovJob({
  country,
  agency,
  roleTitle,
  category,
  eligibility,
  cycle,
  officialUrl,
  summary,
  authorId,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO gov_jobs (id, country, agency, role_title, category, eligibility, cycle, official_url, summary, author_id)
    VALUES (${id}, ${country}, ${agency}, ${roleTitle}, ${category}, ${eligibility}, ${cycle}, ${officialUrl}, ${summary}, ${authorId})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Domain Resources (YouTube, Free Websites, Paid Courses)
async function listDomainResources({
  domainGroup = "",
  domain = "",
  resourceType = "",
  pricing = "",
  search = "",
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM domain_resources ORDER BY upvotes DESC, created_at DESC
  `;
  return rows.filter((r) => {
    const matchGroup =
      !domainGroup ||
      domainGroup === "All" ||
      (r.domain_group || "").toLowerCase() === domainGroup.toLowerCase();
    const matchDomain =
      !domain ||
      domain === "All" ||
      r.domain.toLowerCase() === domain.toLowerCase();
    const matchType =
      !resourceType ||
      resourceType === "All" ||
      r.resource_type.toLowerCase() === resourceType.toLowerCase();
    const matchPricing =
      !pricing ||
      pricing === "all" ||
      (pricing === "free" && !r.is_paid) ||
      (pricing === "paid" && r.is_paid);
    const matchSearch =
      !search ||
      `${r.domain_group || ""} ${r.domain} ${r.title} ${r.provider} ${r.description}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchGroup && matchDomain && matchType && matchPricing && matchSearch;
  });
}

async function createDomainResource({
  domainGroup = "Technical",
  domain,
  resourceType,
  isPaid,
  priceLabel,
  title,
  provider,
  level,
  url,
  videoId = "",
  description,
  authorId,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO domain_resources (id, domain_group, domain, resource_type, is_paid, price_label, title, provider, level, url, video_id, description, author_id)
    VALUES (${id}, ${domainGroup}, ${domain}, ${resourceType}, ${isPaid}, ${priceLabel}, ${title}, ${provider}, ${level}, ${url}, ${videoId}, ${description}, ${authorId})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Global Peers Directory & Private Chat
async function listPeers({
  domain = "",
  state = "",
  city = "",
  country = "",
  studyAbroadCountry = "",
  search = "",
  excludeUserId = "",
  includeAll = false,
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, username, role, college, country, state, city, grad_year, skills, bio, github_url, linkedin_url, target_domain, COALESCE(profile_visibility, 'public') AS profile_visibility, COALESCE(study_abroad_country, '') AS study_abroad_country, xp
    FROM users
    ORDER BY xp DESC, created_at DESC
  `;
  return rows.filter((u) => {
    if (excludeUserId && u.id === excludeUserId) return false;
    if (!includeAll && u.profile_visibility === "private") return false;
    const matchDomain =
      !domain ||
      domain === "All" ||
      `${u.target_domain} ${u.skills}`.toLowerCase().includes(domain.toLowerCase());
    const matchState =
      !state ||
      state === "All" ||
      (u.state || "").toLowerCase() === state.toLowerCase();
    const matchCity =
      !city ||
      city === "All" ||
      (u.city || "").toLowerCase() === city.toLowerCase();
    const matchCountry =
      !country ||
      country === "All" ||
      u.country.toLowerCase().includes(country.toLowerCase());
    const matchAbroad =
      !studyAbroadCountry ||
      studyAbroadCountry === "All" ||
      `${u.study_abroad_country} ${u.country}`
        .toLowerCase()
        .includes(studyAbroadCountry.toLowerCase());
    const matchSearch =
      !search ||
      `${u.username} ${u.college} ${u.country} ${u.state || ""} ${u.city || ""} ${u.skills} ${u.target_domain} ${u.bio} ${u.study_abroad_country || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchDomain && matchState && matchCity && matchCountry && matchAbroad && matchSearch;
  });
}

async function listChatConversations(userId) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT DISTINCT ON (peer_id)
      peer_id,
      u.username AS peer_name,
      u.role AS peer_role,
      u.target_domain AS peer_domain,
      u.linkedin_url AS peer_linkedin,
      last_body,
      last_at,
      unread_count
    FROM (
      SELECT
        CASE WHEN sender_id = ${userId} THEN receiver_id ELSE sender_id END AS peer_id,
        body AS last_body,
        created_at AS last_at,
        (
          SELECT COUNT(*)
          FROM private_messages pm2
          WHERE pm2.sender_id = CASE WHEN pm.sender_id = ${userId} THEN pm.receiver_id ELSE pm.sender_id END
            AND pm2.receiver_id = ${userId}
            AND pm2.is_read = false
        ) AS unread_count
      FROM private_messages pm
      WHERE sender_id = ${userId} OR receiver_id = ${userId}
      ORDER BY created_at DESC
    ) conv
    JOIN users u ON u.id = conv.peer_id
    ORDER BY peer_id, last_at DESC
  `;
  return rows.sort((a, b) => new Date(b.last_at) - new Date(a.last_at));
}

async function getPrivateMessages(userId, peerId) {
  await ensureSchema();
  const sql = getSql();
  await sql`
    UPDATE private_messages
    SET is_read = true
    WHERE sender_id = ${peerId} AND receiver_id = ${userId} AND is_read = false
  `;
  return sql`
    SELECT pm.id, pm.sender_id, pm.receiver_id, pm.body, pm.created_at,
           u.username AS sender_name
    FROM private_messages pm
    JOIN users u ON u.id = pm.sender_id
    WHERE (pm.sender_id = ${userId} AND pm.receiver_id = ${peerId})
       OR (pm.sender_id = ${peerId} AND pm.receiver_id = ${userId})
    ORDER BY pm.created_at ASC
    LIMIT 150
  `;
}

async function sendPrivateMessage({ senderId, receiverId, body }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO private_messages (id, sender_id, receiver_id, body)
    VALUES (${id}, ${senderId}, ${receiverId}, ${body})
    RETURNING id, sender_id, receiver_id, body, created_at
  `;
  return rows[0];
}

// Study Abroad Queries & Answers
async function listAbroadQueries({
  country = "",
  search = "",
  viewer = null,
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const [queries, answers] = await Promise.all([
    sql`
      SELECT id, country, topic, title, body, COALESCE(visibility, 'public') AS visibility, owner_id, author_name, status, created_at
      FROM abroad_queries
      ORDER BY created_at DESC
    `,
    sql`
      SELECT id, query_id, author_id, author_name, body, upvotes, created_at
      FROM abroad_answers
      ORDER BY upvotes DESC, created_at ASC
    `,
  ]);

  const answerMap = {};
  for (const ans of answers) {
    if (!answerMap[ans.query_id]) answerMap[ans.query_id] = [];
    answerMap[ans.query_id].push(ans);
  }

  const viewerId = viewer?.id || "";
  const isMentor = isMentorOrGuideRole(viewer?.role);

  return queries
    .filter((q) => {
      if (
        q.visibility === "private" &&
        !(viewerId && (q.owner_id === viewerId || isMentor))
      ) {
        return false;
      }
      const matchCountry =
        !country ||
        country === "All" ||
        q.country.toLowerCase() === country.toLowerCase();
      const matchSearch =
        !search ||
        `${q.title} ${q.body} ${q.topic} ${q.country} ${q.author_name}`
          .toLowerCase()
          .includes(search.toLowerCase());
      return matchCountry && matchSearch;
    })
    .map((q) => ({
      ...q,
      isPrivate: q.visibility === "private",
      answers: answerMap[q.id] || [],
    }));
}

async function findAbroadQueryById(id) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, country, topic, title, body, COALESCE(visibility, 'public') AS visibility, owner_id, author_name, status, created_at
    FROM abroad_queries
    WHERE id = ${id}
    LIMIT 1
  `;
  return rows[0] || null;
}

async function createAbroadQuery({
  country,
  topic = "Admissions & Visa",
  title,
  body,
  visibility = "public",
  ownerId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeVisibility = visibility === "private" ? "private" : "public";
  const rows = await sql`
    INSERT INTO abroad_queries (id, country, topic, title, body, visibility, owner_id, author_name, status)
    VALUES (${id}, ${country}, ${topic}, ${title}, ${body}, ${safeVisibility}, ${ownerId}, ${authorName}, 'Open')
    RETURNING *
  `;
  if (ownerId) {
    await sql`UPDATE users SET xp = xp + 10 WHERE id = ${ownerId}`;
  }
  return rows[0];
}

async function createAbroadAnswer({ queryId, authorId, authorName, body }) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO abroad_answers (id, query_id, author_id, author_name, body)
    VALUES (${id}, ${queryId}, ${authorId}, ${authorName}, ${body})
    RETURNING *
  `;
  await sql`UPDATE abroad_queries SET status = 'Answered' WHERE id = ${queryId}`;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15, answer_count = answer_count + 1 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Department & Campus Communities
async function listCommunitiesSummary(userId = "") {
  await ensureSchema();
  const sql = getSql();
  const [memberCounts, postCounts, userMemberships] = await Promise.all([
    sql`SELECT community_slug, COUNT(*) AS c FROM community_members GROUP BY community_slug`,
    sql`SELECT community_slug, COUNT(*) AS c FROM community_posts GROUP BY community_slug`,
    userId
      ? sql`SELECT community_slug FROM community_members WHERE user_id = ${userId}`
      : Promise.resolve([]),
  ]);
  const mcMap = Object.fromEntries(memberCounts.map((r) => [r.community_slug, Number(r.c || 0)]));
  const pcMap = Object.fromEntries(postCounts.map((r) => [r.community_slug, Number(r.c || 0)]));
  const joinedSet = new Set(userMemberships.map((r) => r.community_slug));

  return DEPARTMENTS_LIST.map((d) => ({
    ...d,
    memberCount: mcMap[d.slug] || 0,
    postCount: pcMap[d.slug] || 0,
    joined: joinedSet.has(d.slug),
  }));
}

async function toggleCommunityMembership({ slug, userId }) {
  await ensureSchema();
  const sql = getSql();
  const existing = await sql`
    SELECT 1 FROM community_members WHERE community_slug = ${slug} AND user_id = ${userId} LIMIT 1
  `;
  if (existing.length > 0) {
    await sql`DELETE FROM community_members WHERE community_slug = ${slug} AND user_id = ${userId}`;
    return { joined: false };
  }
  await sql`
    INSERT INTO community_members (community_slug, user_id)
    VALUES (${slug}, ${userId})
    ON CONFLICT DO NOTHING
  `;
  await sql`UPDATE users SET xp = xp + 10 WHERE id = ${userId}`;
  return { joined: true };
}

async function listCommunityPosts({ slug, viewer = null, isMember = false }) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, community_slug, title, body, post_type, COALESCE(visibility, 'public') AS visibility, author_id, author_name, upvotes, created_at
    FROM community_posts
    WHERE community_slug = ${slug}
    ORDER BY upvotes DESC, created_at DESC
  `;
  const viewerId = viewer?.id || "";
  const isMentor = isMentorOrGuideRole(viewer?.role);
  return rows.filter(
    (p) =>
      p.visibility !== "members" && p.visibility !== "private"
        ? true
        : isMember || (viewerId && (p.author_id === viewerId || isMentor))
  );
}

async function createCommunityPost({
  slug,
  title,
  body,
  postType = "Discussion",
  visibility = "public",
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeVisibility = visibility === "members" || visibility === "private" ? "members" : "public";
  const rows = await sql`
    INSERT INTO community_posts (id, community_slug, title, body, post_type, visibility, author_id, author_name)
    VALUES (${id}, ${slug}, ${title}, ${body}, ${postType}, ${safeVisibility}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Event Organizing & RSVPs
async function listEvents({
  category = "",
  mode = "",
  state = "",
  city = "",
  search = "",
  userId = "",
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const [rows, rsvpRows] = await Promise.all([
    sql`SELECT * FROM events ORDER BY rsvp_count DESC, created_at DESC`,
    userId
      ? sql`SELECT event_id FROM event_rsvps WHERE user_id = ${userId}`
      : Promise.resolve([]),
  ]);
  const rsvpSet = new Set(rsvpRows.map((r) => r.event_id));
  return rows
    .filter((e) => {
      const matchCat =
        !category ||
        category === "All" ||
        e.category.toLowerCase() === category.toLowerCase();
      const matchMode =
        !mode ||
        mode === "All" ||
        e.mode.toLowerCase() === mode.toLowerCase();
      const matchState =
        !state ||
        state === "All" ||
        (e.state || "").toLowerCase() === state.toLowerCase();
      const matchCity =
        !city ||
        city === "All" ||
        (e.city || "").toLowerCase() === city.toLowerCase();
      const matchSearch =
        !search ||
        `${e.title} ${e.category} ${e.organizer_name} ${e.city} ${e.state} ${e.description}`
          .toLowerCase()
          .includes(search.toLowerCase());
      return matchCat && matchMode && matchState && matchCity && matchSearch;
    })
    .map((e) => ({
      ...e,
      isRsvped: rsvpSet.has(e.id),
    }));
}

async function createEvent({
  title,
  category,
  organizerId,
  organizerName,
  mode = "Hybrid",
  state = "",
  city = "",
  eventDate = "",
  timeSlot = "",
  capacity = 100,
  externalLink = "",
  description = "",
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeCap = Math.max(5, Math.min(10000, Number(capacity) || 100));
  const rows = await sql`
    INSERT INTO events (id, title, category, organizer_id, organizer_name, mode, state, city, event_date, time_slot, capacity, rsvp_count, external_link, description)
    VALUES (${id}, ${title}, ${category}, ${organizerId}, ${organizerName}, ${mode}, ${state}, ${city}, ${eventDate}, ${timeSlot}, ${safeCap}, 1, ${externalLink}, ${description})
    RETURNING *
  `;
  if (organizerId) {
    await sql`
      INSERT INTO event_rsvps (event_id, user_id)
      VALUES (${id}, ${organizerId})
      ON CONFLICT DO NOTHING
    `;
    await sql`UPDATE users SET xp = xp + 20 WHERE id = ${organizerId}`;
  }
  return rows[0];
}

async function toggleEventRsvp({ eventId, userId }) {
  await ensureSchema();
  const sql = getSql();
  const existing = await sql`
    SELECT 1 FROM event_rsvps WHERE event_id = ${eventId} AND user_id = ${userId} LIMIT 1
  `;
  if (existing.length > 0) {
    await sql`DELETE FROM event_rsvps WHERE event_id = ${eventId} AND user_id = ${userId}`;
    await sql`UPDATE events SET rsvp_count = GREATEST(0, rsvp_count - 1) WHERE id = ${eventId}`;
    return { rsvped: false };
  }
  await sql`
    INSERT INTO event_rsvps (event_id, user_id)
    VALUES (${eventId}, ${userId})
    ON CONFLICT DO NOTHING
  `;
  await sql`UPDATE events SET rsvp_count = rsvp_count + 1 WHERE id = ${eventId}`;
  await sql`UPDATE users SET xp = xp + 10 WHERE id = ${userId}`;
  return { rsvped: true };
}

// Exam Prep Contributions
async function listExamTips(examId = "") {
  await ensureSchema();
  const sql = getSql();
  if (examId) {
    return sql`SELECT * FROM exam_tips WHERE exam_id = ${examId} ORDER BY created_at DESC`;
  }
  return sql`SELECT * FROM exam_tips ORDER BY created_at DESC`;
}

async function createExamTip({
  examId,
  authorId,
  authorName,
  resourceTitle,
  resourceType = "Free",
  url = "",
  note = "",
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO exam_tips (id, exam_id, author_id, author_name, resource_title, resource_type, url, note)
    VALUES (${id}, ${examId}, ${authorId}, ${authorName}, ${resourceTitle}, ${resourceType}, ${url}, ${note})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Private Wellness Mood Check-ins
async function listWellnessCheckins(userId) {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT id, mood, energy_level, note, created_at
    FROM wellness_checkins
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT 10
  `;
}

async function createWellnessCheckin({
  userId,
  mood = "Balanced",
  energyLevel = 3,
  note = "",
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const safeEnergy = Math.max(1, Math.min(5, Number(energyLevel) || 3));
  const rows = await sql`
    INSERT INTO wellness_checkins (id, user_id, mood, energy_level, note)
    VALUES (${id}, ${userId}, ${mood}, ${safeEnergy}, ${note})
    RETURNING id, mood, energy_level, note, created_at
  `;
  return rows[0];
}

// Regional Notifications & Live Alerts Hub
async function listNotifications({
  category = "",
  region = "",
  search = "",
} = {}) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM notifications ORDER BY created_at DESC
  `;
  return rows.filter((n) => {
    const matchCat =
      !category ||
      category === "All" ||
      n.category.toLowerCase() === category.toLowerCase();
    const matchReg =
      !region ||
      region === "All" ||
      n.region.toLowerCase().includes(region.toLowerCase()) ||
      n.region.toLowerCase().includes("all india") ||
      n.region.toLowerCase().includes("global");
    const matchSearch =
      !search ||
      `${n.title} ${n.category} ${n.region} ${n.stream} ${n.summary} ${n.deadline}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchCat && matchReg && matchSearch;
  });
}

async function createNotification({
  category = "Exam Alert",
  region = "All India",
  stream = "All Streams",
  title,
  deadline = "",
  summary = "",
  officialUrl = "",
  sourceType = "Community Alert",
  authorId,
  authorName,
}) {
  await ensureSchema();
  const sql = getSql();
  const id = generateId();
  const rows = await sql`
    INSERT INTO notifications (id, category, region, stream, title, deadline, summary, official_url, source_type, author_id, author_name)
    VALUES (${id}, ${category}, ${region}, ${stream}, ${title}, ${deadline}, ${summary}, ${officialUrl}, ${sourceType}, ${authorId}, ${authorName})
    RETURNING *
  `;
  if (authorId) {
    await sql`UPDATE users SET xp = xp + 15 WHERE id = ${authorId}`;
  }
  return rows[0];
}

// Gemini Response Cache
async function getCachedAiResponse(cacheKey, maxAgeHours = 6) {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT cache_key, topic, reply, citations_json, model_used, created_at
    FROM ai_cache
    WHERE cache_key = ${cacheKey}
      AND created_at >= NOW() - (${maxAgeHours} * INTERVAL '1 hour')
    LIMIT 1
  `;
  if (!rows[0]) return null;
  let citations = [];
  try {
    citations = JSON.parse(rows[0].citations_json || "[]");
  } catch {}
  return {
    ...rows[0],
    citations,
  };
}

async function setCachedAiResponse({
  cacheKey,
  topic = "study-guide",
  reply,
  citations = [],
  modelUsed = "gemini-4-hydrogen",
}) {
  await ensureSchema();
  const sql = getSql();
  const citationsJson = JSON.stringify(citations || []);
  await sql`
    INSERT INTO ai_cache (cache_key, topic, reply, citations_json, model_used, created_at)
    VALUES (${cacheKey}, ${topic}, ${reply}, ${citationsJson}, ${modelUsed}, NOW())
    ON CONFLICT (cache_key) DO UPDATE
      SET reply = EXCLUDED.reply,
          citations_json = EXCLUDED.citations_json,
          model_used = EXCLUDED.model_used,
          created_at = NOW()
  `;
  return true;
}

async function updateUserFocusTrack(userId, focusTrack = "all") {
  await ensureSchema();
  const sql = getSql();
  await sql`
    UPDATE users SET focus_track = ${focusTrack || "all"} WHERE id = ${userId}
  `;
  return focusTrack || "all";
}

async function getPracticeProgress(userId) {
  await ensureSchema();
  const sql = getSql();
  return sql`
    SELECT problem_id, status, note, updated_at
    FROM practice_progress
    WHERE user_id = ${userId}
    ORDER BY updated_at DESC
  `;
}

async function upsertPracticeProgress({
  userId,
  problemId,
  status = "attempted",
  note = "",
}) {
  await ensureSchema();
  const sql = getSql();
  const safeStatus = ["pending", "attempted", "solved"].includes(status)
    ? status
    : "attempted";
  const existing = await sql`
    SELECT id, status FROM practice_progress
    WHERE user_id = ${userId} AND problem_id = ${problemId}
    LIMIT 1
  `;
  if (existing.length > 0) {
    const wasSolved = existing[0].status === "solved";
    await sql`
      UPDATE practice_progress
      SET status = ${safeStatus}, note = ${note}, updated_at = NOW()
      WHERE id = ${existing[0].id}
    `;
    if (!wasSolved && safeStatus === "solved") {
      await sql`UPDATE users SET xp = xp + 10 WHERE id = ${userId}`;
    }
    return { problem_id: problemId, status: safeStatus, note, newlySolved: !wasSolved && safeStatus === "solved" };
  }
  const id = generateId();
  await sql`
    INSERT INTO practice_progress (id, user_id, problem_id, status, note)
    VALUES (${id}, ${userId}, ${problemId}, ${safeStatus}, ${note})
  `;
  if (safeStatus === "solved") {
    await sql`UPDATE users SET xp = xp + 10 WHERE id = ${userId}`;
  }
  return { problem_id: problemId, status: safeStatus, note, newlySolved: safeStatus === "solved" };
}

module.exports = {
  getDatabaseUrl,
  ensureSchema,
  ping,
  getEcosystemStats,
  findUserById,
  findUserByEmail,
  findUserByUsername,
  createUser,
  updateUserProfile,
  listUsers,
  findQuestionsByCategory,
  findQuestionById,
  createQuestion,
  findAnswersByQuestion,
  createAnswer,
  listComments,
  createComment,
  listHackathons,
  createHackathon,
  listHackathonTeams,
  createHackathonTeam,
  createTeamJoinRequest,
  listStartups,
  createStartup,
  createStartupApplication,
  listProjects,
  createProject,
  listMentors,
  findMentorById,
  findHackathonTeamById,
  findStartupById,
  findAnswerById,
  getStudentBookedMentorIds,
  createMentor,
  createMentorshipRequest,
  listBlogs,
  findBlogById,
  createBlog,
  listInterviewExperiences,
  createInterviewExperience,
  getRoadmapProgress,
  toggleRoadmapStep,
  toggleUpvote,
  toggleBookmark,
  getUserDashboardData,
  createContactMessage,
  listGovJobs,
  createGovJob,
  listDomainResources,
  createDomainResource,
  listPeers,
  listChatConversations,
  getPrivateMessages,
  sendPrivateMessage,
  listAbroadQueries,
  findAbroadQueryById,
  createAbroadQuery,
  createAbroadAnswer,
  listCommunitiesSummary,
  toggleCommunityMembership,
  listCommunityPosts,
  createCommunityPost,
  listEvents,
  createEvent,
  toggleEventRsvp,
  listExamTips,
  createExamTip,
  listWellnessCheckins,
  createWellnessCheckin,
  listNotifications,
  createNotification,
  getCachedAiResponse,
  setCachedAiResponse,
  updateUserFocusTrack,
  getPracticeProgress,
  upsertPracticeProgress,
};
