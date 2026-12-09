const crypto = require("crypto");
const { GoogleGenAI } = require("@google/genai");
const { generateSupportiveReply } = require("./wellnessBot");
const { answerStudentQuery, retrieveRelevantDocs } = require("./aiEngine");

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

function extractInteractionText(interaction) {
  if (!interaction) return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.outputs)) {
    const parts = [];
    for (const out of interaction.outputs) {
      if (typeof out?.text === "string") parts.push(out.text);
      else if (Array.isArray(out?.content)) {
        for (const p of out.content) {
          if (typeof p?.text === "string") parts.push(p.text);
        }
      }
    }
    if (parts.join("").trim()) return parts.join("\n").trim();
  }
  if (Array.isArray(interaction.steps)) {
    const parts = [];
    for (const step of interaction.steps) {
      for (const p of step?.content || []) {
        if (typeof p?.text === "string") parts.push(p.text);
      }
    }
    if (parts.join("").trim()) return parts.join("\n").trim();
  }
  return "";
}

function buildCuratedStudyGuide({ region, stream, language, query, history }) {
  const rag = answerStudentQuery({ query, stream, region, language, history });
  return {
    ...rag,
    geminiConfigured: Boolean(getGeminiApiKey()),
  };
}

/**
 * Hybrid AI Study Advisor:
 * 1) Retrieves relevant domain resources, notebooks, quick notes, exams & practice drills via BM25 RAG.
 * 2) When GEMINI_API_KEY / GOOGLE_API_KEY is present, calls @google/genai grounded with retrieved context & Google Search.
 * 3) Otherwise delivers accurate zero-hallucination BM25 RAG guidance with verified links & citations.
 */
async function askRegionalStudyGuide(
  { region = "All India", stream = "All Streams", language = "English", query = "", history = [] },
  store
) {
  const cleanQuery = String(query || "").trim().slice(0, 500);
  if (!cleanQuery) {
    return buildCuratedStudyGuide({ region, stream, language, query: stream, history });
  }

  const hasHistory = Array.isArray(history) && history.length > 0;
  const cacheKey = makeCacheKey("study-guide", {
    region,
    stream,
    language,
    query: cleanQuery.toLowerCase(),
  });

  if (!hasHistory && store && typeof store.getCachedAiResponse === "function") {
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
    return buildCuratedStudyGuide({ region, stream, language, query: cleanQuery, history });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const { hits } = retrieveRelevantDocs({ query: cleanQuery, stream, region, history });
    const ragContext = hits
      .slice(0, 5)
      .map((h) => `- [${h.badge}] ${h.title}: ${h.snippet} (${h.url})`)
      .join("\n");

    const convHistory = (Array.isArray(history) ? history : [])
      .slice(-4)
      .map((m) => `${m.role === "assistant" ? "Tutor" : "Student"}: ${String(m.content || "").slice(0, 260)}`)
      .join("\n");

    const prompt = [
      `Student Region / State / Country: ${region}`,
      `Domain / Exam Stream: ${stream}`,
      `Preferred Language: ${language}`,
      convHistory ? `Recent Conversation:\n${convHistory}` : "",
      ragContext ? `Verified VishwaConnect Knowledge Context:\n${ragContext}` : "",
      `Current Question: ${cleanQuery}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      input: prompt,
      system_instruction:
        "You are VishwaConnect's expert AI Study Mentor & Career Advisor across Engineering, Design, Finance/CA/CFA/MBA, Law/UPSC, Medical/Psychology, and PhD/Study Abroad. Give accurate, structured answers grounded in the provided knowledge context and Google Search. Reply cleanly in the student's requested language and avoid citing unrelated domains.",
      tools: [{ type: "google_search" }],
      store: false,
    });

    const reply = extractInteractionText(interaction);
    if (!reply) {
      return buildCuratedStudyGuide({ region, stream, language, query: cleanQuery, history });
    }
    const webCitations = extractCitations(interaction);
    const ragFallback = buildCuratedStudyGuide({ region, stream, language, query: cleanQuery, history });
    const combinedCitations = [...webCitations, ...(ragFallback.citations || [])].slice(0, 6);

    if (!hasHistory && store && typeof store.setCachedAiResponse === "function") {
      try {
        await store.setCachedAiResponse({
          cacheKey,
          topic: "study-guide",
          reply,
          citations: combinedCitations,
          modelUsed: DEFAULT_MODEL,
        });
      } catch {}
    }

    return {
      ok: true,
      mode: "gemini-live",
      model: DEFAULT_MODEL,
      reply,
      citations: combinedCitations,
      followUps: ragFallback.followUps,
      geminiConfigured: true,
    };
  } catch (err) {
    return {
      ...buildCuratedStudyGuide({ region, stream, language, query: cleanQuery, history }),
      fallbackReason: err?.message || "gemini_unavailable",
    };
  }
}

/**
 * Mental Wellbeing chat: ALWAYS runs deterministic Tele-MANAS (14416) / 988 crisis
 * guardrail first, supports multi-turn context, and uses Gemini when configured.
 */
async function askWellbeingCompanion(rawMessage, history = []) {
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
    const prevTurns = Array.isArray(history) ? history.length : 0;
    const reply =
      prevTurns >= 2 && !deterministic.triggerBreathing
        ? `${deterministic.reply}\n\nSince we've been chatting for a few turns, would setting a tiny 10-minute focus block or saving a private check-in below help lighten the load right now?`
        : deterministic.reply;
    return {
      ...deterministic,
      reply,
      mode: "built-in-support",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      input: cleanMsg,
      system_instruction:
        "You are Campus Mind on VishwaConnect, a warm, empathetic, non-clinical student wellbeing supporter. Help college students and exam aspirants with stress pacing, burnout recovery, loneliness, and overwhelm using calm, practical micro-steps. Never claim to diagnose or replace therapy. Keep answers concise (4-7 sentences) and encouraging.",
      store: false,
    });
    const text = extractInteractionText(interaction);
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
  extractInteractionText,
  buildCuratedStudyGuide,
  askRegionalStudyGuide,
  askWellbeingCompanion,
};
