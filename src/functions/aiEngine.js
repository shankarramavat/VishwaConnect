// Built-in AI/ML Retrieval-Augmented Generation (BM25 + Domain Classifier + Intent Router)
// Indexes VishwaConnect's verified Study Notebooks, Quick Notes, Domain Resources, Exams, Practice Drills, Mentors & Alerts.

const {
  EXAM_TRACKS,
  STARTER_DOMAIN_RESOURCES,
  STARTER_NOTIFICATIONS,
  STARTER_PRACTICE_PROBLEMS,
  PRACTICE_PLATFORMS,
  STARTER_MENTORS,
  ABROAD_COUNTRIES,
} = require("../db/seedData");
const { PREP_SUBJECTS } = require("../db/prepData");

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "in", "on", "at", "for", "of",
  "to", "and", "or", "with", "from", "by", "this", "that", "these", "those",
  "how", "what", "which", "who", "where", "when", "why", "can", "could", "should",
  "would", "give", "me", "my", "our", "your", "i", "we", "you", "best", "good",
  "top", "free", "study", "material", "materials", "notes", "help", "need",
  "want", "learn", "please", "tell", "about", "find", "show", "prep", "prepare",
]);

const DOMAIN_ONTOLOGY = {
  tech: [
    "dsa", "algorithm", "algorithms", "coding", "code", "programming", "software",
    "web", "fullstack", "react", "node", "javascript", "python", "java", "cpp",
    "ai", "ml", "aiml", "data", "science", "machine", "learning", "deep",
    "system", "design", "hld", "lld", "dbms", "sql", "os", "operating", "network",
    "cloud", "cyber", "cybersecurity", "gate", "btech", "cse", "it", "dijkstra",
    "bellman", "dp", "dynamic", "graph", "tree", "binary", "leetcode", "codechef", "cses",
  ],
  design: [
    "design", "ui", "ux", "uiux", "figma", "graphic", "video", "typography",
    "contrast", "wcag", "portfolio", "heuristic", "dailyui", "wireframe", "product",
  ],
  finance: [
    "finance", "financial", "accounting", "ca", "icai", "cs", "icsi", "cfa",
    "cat", "gmat", "mba", "banking", "ibps", "sebi", "valuation", "dcf", "wacc",
    "ebitda", "depreciation", "budget", "investment", "fintech", "pm", "consulting",
  ],
  "law-civil": [
    "law", "clat", "llb", "judiciary", "upsc", "ias", "ips", "mpsc", "psc",
    "ssc", "civil", "constitutional", "polity", "ethics", "governance", "parliament",
    "bill", "kanoon", "legal", "basic", "structure", "kesavananda",
  ],
  "medical-psych": [
    "medical", "mbbs", "neet", "usmle", "inicet", "clinical", "ecg", "pericarditis",
    "stemi", "cardio", "pharmacology", "pathology", "acid", "winters", "anion",
    "psychology", "psych", "cbt", "nimhans", "manas", "pubmed", "behavioral",
  ],
  "phd-abroad": [
    "phd", "research", "paper", "arxiv", "sop", "abroad", "gre", "ielts", "toefl",
    "germany", "usa", "uk", "canada", "australia", "singapore", "visa", "daad",
    "scholarship", "fellowship", "jrf", "csir", "ugc", "cold", "email",
  ],
};

function inferTrackFromText(text) {
  const tokens = tokenize(text, false);
  const scores = {};
  for (const [track, vocab] of Object.entries(DOMAIN_ONTOLOGY)) {
    const vocabSet = new Set(vocab);
    let score = 0;
    for (const t of tokens) {
      if (vocabSet.has(t)) score += 1;
    }
    if (score > 0) scores[track] = score;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return ranked[0] ? ranked[0][0] : "all";
}

function tokenize(text, dropStop = true) {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+.#]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (!dropStop) return words;
  const filtered = words.filter((w) => !STOP_WORDS.has(w));
  return filtered.length ? filtered : words;
}

let cachedIndex = null;

function buildKnowledgeIndex() {
  if (cachedIndex) return cachedIndex;

  const docs = [];

  // 1. Quick Notes & Syllabi from PrepKit Notebooks (Highest explanatory value)
  for (const subj of PREP_SUBJECTS) {
    for (const note of subj.quickNotes || []) {
      docs.push({
        id: `note_${subj.slug}_${docs.length}`,
        kind: "quick-note",
        track: subj.track,
        title: `${subj.shortLabel}: ${note.q}`,
        snippet: note.a,
        url: `/prep/${subj.slug}`,
        badge: "Quick Note",
      });
    }
    const unitNames = subj.sections.map((s) => `${s.title} (${s.topics.map((t) => t.title).join("; ")})`).join(" | ");
    docs.push({
      id: `subj_${subj.slug}`,
      kind: "notebook",
      track: subj.track,
      title: `${subj.title} — Study Notebook & Syllabus`,
      snippet: `${subj.tagline} Topics: ${unitNames}`,
      url: `/prep/${subj.slug}`,
      badge: "Study Notebook",
    });
  }

  // 2. Domain Resources (YouTube + Websites + Paid Courses)
  for (const r of STARTER_DOMAIN_RESOURCES) {
    const inferredTrack = inferTrackFromText(`${r.domain} ${r.domain_group} ${r.title} ${r.description}`);
    docs.push({
      id: r.id,
      kind: "resource",
      track: inferredTrack,
      title: r.title,
      snippet: `[${r.resource_type} · ${r.price_label}] ${r.description}`,
      url: r.url,
      internalUrl: `/resources?domain=${encodeURIComponent(r.domain)}`,
      badge: r.resource_type,
      domain: r.domain,
    });
  }

  // 3. Exam Tracks
  for (const ex of EXAM_TRACKS) {
    docs.push({
      id: ex.id,
      kind: "exam",
      track: inferTrackFromText(`${ex.name} ${ex.short_name} ${ex.category}`),
      title: `${ex.short_name} — ${ex.name}`,
      snippet: `Syllabus: ${ex.syllabus_focus}. Free prep: ${ex.free_resources}. Official: ${ex.official_url}`,
      url: `/exams?q=${encodeURIComponent(ex.short_name)}`,
      externalUrl: ex.official_url,
      badge: "Exam Track",
    });
  }

  // 4. Interactive Practice Drills & Free Platforms
  for (const p of STARTER_PRACTICE_PROBLEMS) {
    docs.push({
      id: p.id,
      kind: "practice",
      track: p.track,
      title: `${p.title} (${p.difficulty} Drill)`,
      snippet: `${p.prompt} Approach: ${p.sample_approach}`,
      url: `/practice#${p.id}`,
      badge: "Practice Drill",
    });
  }

  for (const pl of PRACTICE_PLATFORMS) {
    docs.push({
      id: pl.id,
      kind: "platform",
      track: pl.track,
      title: pl.name,
      snippet: `[${pl.cost}] ${pl.summary} (${pl.focus})`,
      url: pl.url,
      badge: "Free Arena",
    });
  }

  // 5. Regional & National Notifications + Scholarships
  for (const n of STARTER_NOTIFICATIONS) {
    docs.push({
      id: n.id,
      kind: "notification",
      track: inferTrackFromText(`${n.stream} ${n.title} ${n.summary}`),
      title: `${n.title} (${n.region})`,
      snippet: `${n.deadline} — ${n.summary}`,
      url: n.official_url,
      badge: n.category,
    });
  }

  // 6. Mentors
  for (const m of STARTER_MENTORS) {
    docs.push({
      id: m.id,
      kind: "mentor",
      track: inferTrackFromText(`${m.domain} ${m.headline} ${m.topics}`),
      title: `${m.name} — ${m.mentor_role} (${m.city}, ${m.state})`,
      snippet: `${m.headline}. Topics: ${m.topics}. 1st Session Free.`,
      url: `/mentors?state=${encodeURIComponent(m.state || "")}&city=${encodeURIComponent(m.city || "")}`,
      badge: "1st Session Free",
    });
  }

  // Compute IDF weights for BM25
  const df = new Map();
  const tokenizedDocs = docs.map((doc) => {
    const terms = tokenize(`${doc.title} ${doc.title} ${doc.snippet} ${doc.domain || ""}`);
    const unique = new Set(terms);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
    const tf = new Map();
    for (const t of terms) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    return { ...doc, tf, length: Math.max(1, terms.length) };
  });

  const avgLen =
    tokenizedDocs.reduce((acc, d) => acc + d.length, 0) / Math.max(1, tokenizedDocs.length);

  cachedIndex = { docs: tokenizedDocs, df, totalDocs: tokenizedDocs.length, avgLen };
  return cachedIndex;
}

function classifyIntent(query) {
  const q = String(query || "").toLowerCase();
  if (/(plan|roadmap|schedule|week|month|days|strategy|crack|timeline)/i.test(q)) {
    return "study_plan";
  }
  if (/(explain|what is|difference|walk through|formula|how does|vs |compare|concept)/i.test(q)) {
    return "explain";
  }
  if (/(mentor|teacher|coach|guide|pune|mumbai|delhi|session)/i.test(q)) {
    return "mentors";
  }
  if (/(scholarship|mahadbt|nsp|deadline|notification|alert|fee)/i.test(q)) {
    return "notifications";
  }
  if (/(practice|drill|problem|question|solve|leetcode|codechef|mock)/i.test(q)) {
    return "practice";
  }
  if (/(abroad|germany|usa|uk|canada|sop|visa|masters|ielts|gre)/i.test(q)) {
    return "abroad";
  }
  return "resources";
}

function retrieveRelevantDocs({ query, stream = "", region = "", history = [] }) {
  const index = buildKnowledgeIndex();
  const prevUserTurns = (Array.isArray(history) ? history : [])
    .filter((m) => m && m.role === "user")
    .slice(-2)
    .map((m) => m.content)
    .join(" ");

  const combinedText = `${query} ${stream && stream !== "All Streams" ? stream : ""} ${region && region !== "All India" ? region : ""}`.trim();
  const detectedFromQuery = inferTrackFromText(`${query} ${prevUserTurns}`);
  const targetTrack =
    detectedFromQuery !== "all"
      ? detectedFromQuery
      : inferTrackFromText(stream || "");

  const queryTerms = tokenize(
    `${query} ${query.length < 24 && prevUserTurns ? prevUserTurns : ""} ${stream !== "All Streams" ? stream : ""} ${region !== "All India" ? region : ""}`
  );
  const queryLower = combinedText.toLowerCase();

  const k1 = 1.4;
  const b = 0.7;

  const scored = index.docs.map((doc) => {
    let bm25 = 0;
    for (const term of queryTerms) {
      const f = doc.tf.get(term) || 0;
      if (f > 0) {
        const docFreq = index.df.get(term) || 1;
        const idf = Math.log(1 + (index.totalDocs - docFreq + 0.5) / (docFreq + 0.5));
        bm25 += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * doc.length) / index.avgLen));
      }
    }

    // Exact phrase & track alignment
    if (queryLower.length >= 3 && doc.title.toLowerCase().includes(queryLower)) {
      bm25 += 4.5;
    }
    if (targetTrack !== "all") {
      if (doc.track === targetTrack) bm25 += 3.2;
      else if (doc.track !== "all") bm25 -= 2.2;
    }

    return { doc, score: bm25 };
  });

  const sorted = scored
    .filter((item) => item.score > 0.5)
    .sort((a, b2) => b2.score - a.score);

  return {
    targetTrack,
    intent: classifyIntent(query),
    hits: sorted.slice(0, 10).map((s) => s.doc),
  };
}

function answerStudentQuery({
  query = "",
  stream = "All Streams",
  region = "All India",
  language = "English",
  history = [],
}) {
  const cleanQuery = String(query || "").trim();
  const { targetTrack, intent, hits } = retrieveRelevantDocs({
    query: cleanQuery || stream,
    stream,
    region,
    history,
  });

  const notes = hits.filter((d) => d.kind === "quick-note" || d.kind === "notebook");
  const resources = hits.filter((d) => d.kind === "resource" || d.kind === "platform");
  const exams = hits.filter((d) => d.kind === "exam");
  const drills = hits.filter((d) => d.kind === "practice");
  const alerts = hits.filter((d) => d.kind === "notification");
  const mentors = hits.filter((d) => d.kind === "mentor");

  const lines = [];
  const headerContext = [
    stream && stream !== "All Streams" ? stream : targetTrack !== "all" ? targetTrack.toUpperCase() : "All Streams",
    region && region !== "All India" ? region : "",
    language && language !== "English" ? `Language: ${language}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  if (intent === "explain" && notes.length) {
    lines.push(`Concept Breakdown (${headerContext}):`);
    for (const n of notes.slice(0, 2)) {
      lines.push(`\n• ${n.title}\n  ${n.snippet}`);
    }
  } else if (intent === "study_plan") {
    lines.push(`Focused Action Plan (${headerContext}):`);
    lines.push(
      `\n• Week 1–2 (Core Syllabus): Work unit-by-unit through ${notes[0] ? notes[0].title : "your structured Study Notebook"} and check off completed topics.`
    );
    lines.push(
      `• Week 3 (Hands-On Practice): Solve daily timed prompts in ${drills[0] ? drills[0].title : "the Practice Arena"} and review Quick Notes before mocks.`
    );
    lines.push(
      `• Week 4 (Mentorship & Final Review): Use Plan Analyzer (/practice) to target weaker difficulty levels and book your free 1st session with ${mentors[0] ? mentors[0].title : "a stream mentor"}.`
    );
  } else {
    lines.push(`Curated Guidance & Verified Materials (${headerContext}):`);
  }

  if (exams.length && intent !== "explain") {
    lines.push(`\n• Exam Track: ${exams[0].title} — ${exams[0].snippet}`);
  } else if (notes.length && intent !== "explain") {
    lines.push(`\n• Study Notebook & Quick Note: ${notes[0].title} — ${notes[0].snippet}`);
  }

  if (resources.length) {
    lines.push("\n• Verified Learning Materials:");
    for (const r of resources.slice(0, 3)) {
      lines.push(`  - ${r.title}: ${r.snippet}`);
    }
  }

  if (drills.length) {
    lines.push(`\n• Recommended Drill: ${drills[0].title}`);
  }

  if (alerts.length && (intent === "notifications" || region !== "All India")) {
    lines.push("\n• Relevant Scholarships & Alerts:");
    for (const a of alerts.slice(0, 2)) {
      lines.push(`  - ${a.title}: ${a.snippet}`);
    }
  }

  if (mentors.length && (intent === "mentors" || intent === "study_plan")) {
    lines.push(`\n• Mentor (1st Session Free): ${mentors[0].title}`);
  }

  if (!hits.length) {
    lines.push(
      "\n• Tip: Try asking about a specific topic or exam (e.g. 'Explain Dijkstra vs Bellman-Ford', 'CA DCF formula', 'NEET PG pericarditis ECG', 'UPSC Basic Structure', or '4-week GATE plan')."
    );
  }

  const citations = [];
  const seenUrls = new Set();
  for (const d of [...notes.slice(0, 1), ...resources.slice(0, 3), ...exams.slice(0, 1), ...drills.slice(0, 1), ...alerts.slice(0, 1), ...mentors.slice(0, 1)]) {
    if (d.url && !seenUrls.has(d.url)) {
      seenUrls.add(d.url);
      citations.push({ title: d.title, url: d.url, badge: d.badge || "Verified" });
    }
  }
  if (!citations.length) {
    citations.push(
      { title: "All Study Notebooks", url: "/prep", badge: "PrepKit" },
      { title: "All-Domain Learning Hub", url: "/resources", badge: "Videos & Courses" },
      { title: "Practice Arena & Plan Analyzer", url: "/practice", badge: "Practice" }
    );
  }

  const followUps = [
    targetTrack !== "all" ? `Build a 4-week ${targetTrack} study plan` : "Build a 4-week GATE / Interview study plan",
    "Show free practice drills for this topic",
    "Find mentors with 1st free session",
  ];

  return {
    ok: true,
    mode: "rag-copilot",
    model: "vishwaconnect-bm25-rag",
    reply: lines.join("\n"),
    citations: citations.slice(0, 6),
    followUps,
    detectedTrack: targetTrack,
    intent,
  };
}

module.exports = {
  buildKnowledgeIndex,
  retrieveRelevantDocs,
  answerStudentQuery,
  inferTrackFromText,
};
