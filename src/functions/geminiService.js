const crypto = require("crypto");
const { GoogleGenAI } = require("@google/genai");
const {
  EXAM_TRACKS,
  STARTER_DOMAIN_RESOURCES,
  STARTER_NOTIFICATIONS,
} = require("../db/seedData");
const { generateSupportiveReply } = require("./wellnessBot");

const DEFAULT_MODEL = "gemini-4-hydrogen";

function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function makeCacheKey(topic, parts) {
  return crypto
    .createHash("sha256")
    .update(`${topic}::${JSON.stringify(parts)}`)
    .digest("hex");
}

function extractCitations(interaction) {
  const seen = new Set();
  const out = [];
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    const content = Array.isArray(step?.content) ? step.content : [];
    for (const part of content) {
      const annotations = Array.isArray(part?.annotations)
        ? part.annotations
        : [];
      for (const ann of annotations) {
        if (ann?.url && !seen.has(ann.url)) {
          seen.add(ann.url);
          out.push({
            title: ann.title || ann.url,
            url: ann.url,
          });
        }
      }
    }
  }
  return out.slice(0, 6);
}

function buildCuratedStudyGuide({ region, stream, language, query }) {
  const hay = `${region || ""} ${stream || ""} ${query || ""}`.toLowerCase();
  const tokens = hay.split(/[^a-z0-9+]+/).filter((w) => w.length >= 2);

  const matchedResources = STARTER_DOMAIN_RESOURCES.map((r) => {
    const text = `${r.domain} ${r.domain_group} ${r.title} ${r.description}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (text.includes(t)) score += 3;
    }
    if (!r.is_paid) score += 1;
    return { r, score };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.r);

  const matchedNotifs = STARTER_NOTIFICATIONS.filter((n) => {
    const t = `${n.region} ${n.stream} ${n.title}`.toLowerCase();
    return tokens.some((w) => t.includes(w));
  }).slice(0, 2);

  const matchedExam = EXAM_TRACKS.find((e) => {
    const t = `${e.short_name} ${e.name} ${e.category} ${e.audience}`.toLowerCase();
    return tokens.some((w) => t.includes(w));
  });

  const lines = [];
  lines.push(
    `Here is a curated study & resource plan${region ? ` for ${region}` : ""}${stream ? ` (${stream})` : ""}${language && language !== "English" ? ` · Requested Language: ${language}` : ""}:`
  );

  if (matchedExam) {
    lines.push(
      `\n• Key Exam Track (${matchedExam.name}): Focus on ${matchedExam.syllabus_focus}. Free prep: ${matchedExam.free_resources}.`
    );
  }
  if (matchedResources.length) {
    lines.push("\n• Recommended Resources (Free & Verified):");
    for (const r of matchedResources) {
      lines.push(`  - ${r.title} [${r.price_label}] — ${r.description}`);
    }
  }
  if (matchedNotifs.length) {
    lines.push("\n• Relevant Regional / National Alerts:");
    for (const n of matchedNotifs) {
      lines.push(`  - ${n.title} (${n.deadline})`);
    }
  }
  lines.push(
    "\n• National Open Access Portals: Use SWAYAM (swayam.gov.in) for multilingual IIT/UGC courses, National Scholarship Portal (scholarships.gov.in) for central/state grants, and e-PG Pathshala for postgraduate modules."
  );

  const citations = [
    ...matchedResources.map((r) => ({ title: r.title, url: r.url })),
    ...matchedNotifs.map((n) => ({ title: n.title, url: n.official_url })),
  ];
  if (matchedExam) {
    citations.push({
      title: `${matchedExam.short_name} Official Portal`,
      url: matchedExam.official_url,
    });
  }

  return {
    ok: true,
    mode: "curated-fallback",
    model: "built-in-catalog",
    reply: lines.join("\n"),
    citations: citations.slice(0, 6),
    geminiConfigured: Boolean(getGeminiApiKey()),
  };
}

/**
 * Queries Gemini Interactions API (with Google Search grounding & Neon cache)
 * for regional exam notifications, scholarships, multilingual guidance, and resources.
 */
async function askRegionalStudyGuide(
  { region = "All India", stream = "All Streams", language = "English", query = "" },
  store
) {
  const cleanQuery = String(query || "").trim().slice(0, 500);
  if (!cleanQuery) {
    return buildCuratedStudyGuide({ region, stream, language, query: stream });
  }

  const cacheKey = makeCacheKey("study-guide", {
    region,
    stream,
    language,
    query: cleanQuery.toLowerCase(),
  });

  if (store && typeof store.getCachedAiResponse === "function") {
    try {
      const cached = await store.getCachedAiResponse(cacheKey, 6);
      if (cached) {
        return {
          ok: true,
          mode: "gemini-cached",
          model: cached.model_used || DEFAULT_MODEL,
          reply: cached.reply,
          citations: cached.citations || [],
          geminiConfigured: Boolean(getGeminiApiKey()),
        };
      }
    } catch {}
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return buildCuratedStudyGuide({ region, stream, language, query: cleanQuery });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      `Student Region / State / Country: ${region}`,
      `Domain / Exam Stream: ${stream}`,
      `Preferred Language: ${language}`,
      `Question: ${cleanQuery}`,
    ].join("\n");

    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      input: prompt,
      system_instruction:
        "You are VishwaConnect's student education & regional opportunity advisor. Provide concise, accurate, structured guidance covering: (1) verified free official portals (SWAYAM, NPTEL, ICAI BOS, NSP, e-PG Pathshala, official exam portals) and paid options if relevant, (2) regional/central scholarships or official exam notifications verified via Google Search, and (3) practical next steps. Reply cleanly in the student's preferred language when requested. Never fabricate deadlines.",
      tools: [{ type: "google_search" }],
      store: false,
    });

    const reply = String(interaction?.output_text || "").trim();
    if (!reply) {
      return buildCuratedStudyGuide({ region, stream, language, query: cleanQuery });
    }
    const citations = extractCitations(interaction);

    if (store && typeof store.setCachedAiResponse === "function") {
      try {
        await store.setCachedAiResponse({
          cacheKey,
          topic: "study-guide",
          reply,
          citations,
          modelUsed: DEFAULT_MODEL,
        });
      } catch {}
    }

    return {
      ok: true,
      mode: "gemini-live",
      model: DEFAULT_MODEL,
      reply,
      citations,
      geminiConfigured: true,
    };
  } catch (err) {
    return {
      ...buildCuratedStudyGuide({ region, stream, language, query: cleanQuery }),
      fallbackReason: err?.message || "gemini_unavailable",
    };
  }
}

/**
 * Upgrades Mental Wellbeing chat with Gemini API when configured, while ALWAYS
 * running deterministic crisis detection (Tele-MANAS 14416 / KIRAN / 988) first.
 */
async function askWellbeingCompanion(rawMessage) {
  const deterministic = generateSupportiveReply(rawMessage);
  if (deterministic.isCrisis) {
    return {
      ...deterministic,
      mode: "crisis-guardrail",
    };
  }

  const apiKey = getGeminiApiKey();
  const cleanMsg = String(rawMessage || "").trim().slice(0, 600);
  if (!apiKey || !cleanMsg) {
    return {
      ...deterministic,
      mode: "built-in-support",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      input: cleanMsg,
      system_instruction:
        "You are Campus Mind on VishwaConnect, a warm, empathetic, non-clinical student wellbeing supporter. Help college students and competitive exam aspirants (GATE, UPSC, GRE, GMAT, CA, Medical, PhD, Study Abroad) with stress pacing, burnout recovery, loneliness, and overwhelm using calm, practical micro-steps. Never claim to diagnose or replace therapy. Keep answers concise (4-7 sentences) and encouraging.",
      store: false,
    });
    const text = String(interaction?.output_text || "").trim();
    if (!text) {
      return { ...deterministic, mode: "built-in-support" };
    }
    return {
      isCrisis: false,
      triggerBreathing: deterministic.triggerBreathing,
      reply: text,
      suggestedActions: deterministic.suggestedActions,
      mode: "gemini-live",
    };
  } catch {
    return {
      ...deterministic,
      mode: "built-in-support",
    };
  }
}

module.exports = {
  getGeminiApiKey,
  extractCitations,
  buildCuratedStudyGuide,
  askRegionalStudyGuide,
  askWellbeingCompanion,
};
