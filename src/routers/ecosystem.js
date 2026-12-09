const express = require("express");
const router = new express.Router();
const store = require("../db/store");
const {
  PLACEMENT_TRACKS,
  RESUME_CHECKLIST,
  LEARNING_DOMAINS,
  DOMAIN_GROUPS,
  ABROAD_COUNTRIES,
  ABROAD_CHECKLIST,
  DEPARTMENTS_LIST,
  EXAM_CATEGORIES,
  EXAM_TRACKS,
  EVENT_CATEGORIES,
  WELLNESS_HELPLINES,
  NOTIFICATION_CATEGORIES,
  FOCUS_TRACKS,
  matchesFocus,
  PRACTICE_PLATFORMS,
  STARTER_PRACTICE_PROBLEMS,
} = require("../db/seedData");
const { buildStudentRecommendations } = require("../functions/recommendations");
const {
  askRegionalStudyGuide,
  askWellbeingCompanion,
} = require("../functions/geminiService");
const { requireAuth, setFocusCookie } = require("../middleware/auth");
const {
  PREP_STEPS,
  PREP_PATHS,
  PREP_SUBJECTS,
} = require("../db/prepData");

const AI_RATE_BUCKETS = new Map();
function checkAiRateLimit(req) {
  const key = req.user?.id || req.ip || "anon";
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const entry = AI_RATE_BUCKETS.get(key);
  if (!entry || now - entry.start > windowMs) {
    AI_RATE_BUCKETS.set(key, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function extractYouTubeId(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").split("/")[0];
    }
    if (u.hostname.includes("youtube.com")) {
      if (u.searchParams.get("v")) return u.searchParams.get("v");
      const embedMatch = u.pathname.match(/^\/(embed|shorts)\/([A-Za-z0-9_-]{6,20})/);
      if (embedMatch) return embedMatch[2];
    }
  } catch {
    return "";
  }
  return "";
}

const GOV_COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "Canada",
  "Germany",
  "Australia",
  "Singapore",
  "Global / International",
];

const ALLOWED_UPVOTE_TYPES = new Set([
  "answer",
  "blog",
  "project",
  "experience",
  "resource",
]);

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// 1. Placement Series, Roadmaps & Interview Vault (Free explore; login to save progress or post)
router.get(
  "/placement",
  asyncHandler(async (req, res) => {
    const search = req.query.q ? String(req.query.q).trim() : "";
    const groupFilter = req.query.group ? String(req.query.group).trim() : "";
    const [completedSteps, experiences] = await Promise.all([
      req.user ? store.getRoadmapProgress(req.user.id) : [],
      store.listInterviewExperiences({ search }),
    ]);

    const completedSet = new Set(completedSteps);
    const filteredTracks = PLACEMENT_TRACKS.filter(
      (t) =>
        !groupFilter ||
        groupFilter === "All" ||
        t.group.toLowerCase() === groupFilter.toLowerCase()
    );
    const tracks = filteredTracks.map((track) => {
      const steps = track.steps.map((step) => ({
        ...step,
        completed: completedSet.has(step.id),
      }));
      const completedCount = steps.filter((s) => s.completed).length;
      const percent = Math.round((completedCount / steps.length) * 100);
      return {
        ...track,
        steps,
        completedCount,
        totalCount: steps.length,
        percent,
      };
    });

    const checklist = RESUME_CHECKLIST.map((item) => ({
      ...item,
      completed: completedSet.has(item.id),
    }));

    res.render("placement", {
      pageTitle: "All-Domain Zero-to-Hero Roadmaps & Interview Vault",
      activeNav: "placement",
      domainGroups: DOMAIN_GROUPS,
      groupFilter,
      tracks,
      checklist,
      experiences,
      search,
      saved: req.query.saved === "1",
    });
  })
);

router.post(
  "/placement/experiences",
  requireAuth,
  asyncHandler(async (req, res) => {
    const company = req.body.company ? String(req.body.company).trim() : "";
    const role = req.body.role ? String(req.body.role).trim() : "";
    const difficulty = req.body.difficulty
      ? String(req.body.difficulty).trim()
      : "Medium";
    const outcome = req.body.outcome
      ? String(req.body.outcome).trim()
      : "Selected";
    const rounds = req.body.rounds ? String(req.body.rounds).trim() : "";
    const tips = req.body.tips ? String(req.body.tips).trim() : "";

    if (!company || !role || !tips) {
      return res.redirect("/placement#vault");
    }

    await store.createInterviewExperience({
      company,
      role,
      difficulty,
      outcome,
      rounds,
      tips,
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect("/placement?saved=1#vault");
  })
);

router.post(
  "/api/roadmaps/toggle",
  requireAuth,
  asyncHandler(async (req, res) => {
    const stepId = req.body.stepId ? String(req.body.stepId).trim() : "";
    if (!stepId) {
      return res.status(400).json({ ok: false, error: "stepId is required" });
    }
    const result = await store.toggleRoadmapStep(req.user.id, stepId);
    return res.json({ ok: true, stepId, ...result });
  })
);

// 2. Domain Resources (YouTube, Free Websites, Paid Courses across Tech, Design, Finance & Non-Tech)
router.get(
  "/resources",
  asyncHandler(async (req, res) => {
    const domainGroup = req.query.group ? String(req.query.group).trim() : "";
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const resourceType = req.query.type ? String(req.query.type).trim() : "";
    const pricing = req.query.pricing ? String(req.query.pricing).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const explicitTrack = req.query.track ? String(req.query.track).trim() : "";

    const rawResources = await store.listDomainResources({
      domainGroup,
      domain,
      resourceType,
      pricing,
      search,
    });
    const activeFocus = explicitTrack || req.focusTrack || "all";
    const resources =
      activeFocus !== "all" && !domainGroup && !domain && !search
        ? rawResources.filter((r) =>
            matchesFocus(activeFocus, r.domain, r.domain_group, r.title)
          )
        : rawResources;

    const matchingNotebooks = PREP_SUBJECTS.filter((s) => {
      if (domainGroup) {
        return matchesFocus(
          domainGroup.includes("Design")
            ? "design"
            : domainGroup.includes("Financial")
            ? "finance"
            : domainGroup.includes("Medical")
            ? "medical-psych"
            : domainGroup.includes("Non-Technical")
            ? "law-civil"
            : "tech",
          s.track,
          s.category,
          s.title
        );
      }
      if (domain) {
        return matchesFocus(activeFocus !== "all" ? activeFocus : inferTrackAlias(domain), s.track, s.category, s.title);
      }
      if (activeFocus !== "all") return s.track === activeFocus;
      return true;
    }).slice(0, 4);

    res.render("resources", {
      pageTitle: "All-Domain Learning Hub — YouTube, Free & Paid Resources",
      activeNav: "resources",
      domainGroups: DOMAIN_GROUPS,
      domains: LEARNING_DOMAINS,
      resources,
      matchingNotebooks,
      domainGroup,
      domain,
      resourceType,
      pricing,
      search,
      trackFilter: activeFocus,
      posted: req.query.posted === "1",
    });
  })
);

function inferTrackAlias(text) {
  const s = String(text || "").toLowerCase();
  if (/(design|ui\/ux|graphic)/.test(s)) return "design";
  if (/(finance|accounting|ca |cfa|mba|gmat|cat|product management)/.test(s)) return "finance";
  if (/(medical|neet|usmle|psych)/.test(s)) return "medical-psych";
  if (/(law|clat|civil services|upsc|psc)/.test(s)) return "law-civil";
  if (/(phd|research|abroad)/.test(s)) return "phd-abroad";
  return "tech";
}

router.post(
  "/resources",
  requireAuth,
  asyncHandler(async (req, res) => {
    const domainGroup = req.body.domain_group
      ? String(req.body.domain_group).trim()
      : "Technical";
    const domain = req.body.domain
      ? String(req.body.domain).trim()
      : "DSA & Coding Interviews";
    const resourceType = req.body.resource_type
      ? String(req.body.resource_type).trim()
      : "YouTube";
    const isPaid = resourceType === "Paid Course" || req.body.is_paid === "true";
    const priceLabel = req.body.price_label
      ? String(req.body.price_label).trim()
      : isPaid
      ? "Paid"
      : "Free";
    const title = req.body.title ? String(req.body.title).trim() : "";
    const provider = req.body.provider ? String(req.body.provider).trim() : "";
    const level = req.body.level
      ? String(req.body.level).trim()
      : "Zero → Hero";
    const url = req.body.url ? String(req.body.url).trim() : "";
    const videoId = extractYouTubeId(url);
    const description = req.body.description
      ? String(req.body.description).trim()
      : "";

    if (!title || !url) {
      return res.redirect("/resources");
    }

    await store.createDomainResource({
      domainGroup,
      domain,
      resourceType,
      isPaid,
      priceLabel,
      title,
      provider,
      level,
      url,
      videoId,
      description,
      authorId: req.user.id,
    });
    return res.redirect(`/resources?domain=${encodeURIComponent(domain)}&posted=1`);
  })
);

// 3. Country-Wise Government Jobs (Free explore; login to post or bookmark)
router.get(
  "/gov-jobs",
  asyncHandler(async (req, res) => {
    const country = req.query.country ? String(req.query.country).trim() : "";
    const category = req.query.category
      ? String(req.query.category).trim()
      : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const jobs = await store.listGovJobs({ country, category, search });

    res.render("gov_jobs", {
      pageTitle: "Country-Wise Government & Public Sector Jobs",
      activeNav: "govjobs",
      countries: GOV_COUNTRIES,
      jobs,
      country,
      category,
      search,
      posted: req.query.posted === "1",
    });
  })
);

router.post(
  "/gov-jobs",
  requireAuth,
  asyncHandler(async (req, res) => {
    const country = req.body.country ? String(req.body.country).trim() : "India";
    const agency = req.body.agency ? String(req.body.agency).trim() : "";
    const roleTitle = req.body.role_title
      ? String(req.body.role_title).trim()
      : "";
    const category = req.body.category
      ? String(req.body.category).trim()
      : "Engineering & IT";
    const eligibility = req.body.eligibility
      ? String(req.body.eligibility).trim()
      : "";
    const cycle = req.body.cycle ? String(req.body.cycle).trim() : "";
    const officialUrl = req.body.official_url
      ? String(req.body.official_url).trim()
      : "";
    const summary = req.body.summary ? String(req.body.summary).trim() : "";

    if (!agency || !roleTitle) {
      return res.redirect("/gov-jobs");
    }

    await store.createGovJob({
      country,
      agency,
      roleTitle,
      category,
      eligibility,
      cycle,
      officialUrl,
      summary,
      authorId: req.user.id,
    });
    return res.redirect(`/gov-jobs?country=${encodeURIComponent(country)}&posted=1`);
  })
);

// 4. Peers & District Connect Directory (Free explore; State + City/District filter e.g. Maharashtra -> Pune)
router.get(
  "/people",
  asyncHandler(async (req, res) => {
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const state = req.query.state ? String(req.query.state).trim() : "";
    const city = req.query.city ? String(req.query.city).trim() : "";
    const country = req.query.country ? String(req.query.country).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const abroad = req.query.abroad ? String(req.query.abroad).trim() : "";

    const peers = await store.listPeers({
      domain,
      state,
      city,
      country,
      studyAbroadCountry: abroad,
      search,
      excludeUserId: req.user ? req.user.id : "",
    });

    res.render("people", {
      pageTitle: "Peers & District Connect — LinkedIn & Private Chat",
      activeNav: "people",
      domains: LEARNING_DOMAINS,
      abroadCountries: ABROAD_COUNTRIES,
      peers,
      domain,
      state,
      city,
      country,
      abroad,
      search,
      districtLockActive: Boolean(state || city),
    });
  })
);

// 5. Private 1-on-1 Student Chat (Login required)
router.get(
  "/chat",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [conversations, peers] = await Promise.all([
      store.listChatConversations(req.user.id),
      store.listPeers({ excludeUserId: req.user.id }),
    ]);

    const firstPeerId = conversations[0]?.peer_id || peers[0]?.id || "";
    if (firstPeerId) {
      return res.redirect(`/chat/${encodeURIComponent(firstPeerId)}`);
    }

    return res.render("chat", {
      pageTitle: "Private Messages",
      activeNav: "chat",
      conversations: [],
      peers: [],
      activePeer: null,
      messages: [],
    });
  })
);

router.get(
  "/chat/:peerId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const peerId = req.params.peerId;
    const [activePeer, conversations, peers] = await Promise.all([
      store.findUserById(peerId),
      store.listChatConversations(req.user.id),
      store.listPeers({ excludeUserId: req.user.id }),
    ]);

    if (!activePeer) {
      return res.status(404).send("User not found");
    }

    const rawMessages = await store.getPrivateMessages(req.user.id, peerId);
    const messages = rawMessages.map((m) => ({
      ...m,
      isSelf: m.sender_id === req.user.id,
    }));

    return res.render("chat", {
      pageTitle: `Chat with ${activePeer.username}`,
      activeNav: "chat",
      conversations,
      peers,
      activePeer,
      messages,
    });
  })
);

router.post(
  "/chat/:peerId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const peerId = req.params.peerId;
    const body = req.body.message ? String(req.body.message).trim() : "";
    if (body && peerId && peerId !== req.user.id) {
      const peer = await store.findUserById(peerId);
      if (peer) {
        await store.sendPrivateMessage({
          senderId: req.user.id,
          receiverId: peerId,
          body,
        });
      }
    }
    return res.redirect(`/chat/${encodeURIComponent(peerId)}`);
  })
);

router.get(
  "/api/chat/:peerId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const peer = await store.findUserById(req.params.peerId);
    if (!peer) {
      return res.status(404).json({ ok: false, error: "User not found" });
    }
    const rawMessages = await store.getPrivateMessages(
      req.user.id,
      req.params.peerId
    );
    const messages = rawMessages.map((m) => ({
      ...m,
      isSelf: m.sender_id === req.user.id,
    }));
    return res.json({ ok: true, messages });
  })
);

router.post(
  "/api/chat/:peerId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const peerId = req.params.peerId;
    const body = req.body.message ? String(req.body.message).trim() : "";
    if (!body || !peerId || peerId === req.user.id) {
      return res.status(400).json({ ok: false, error: "Valid message required" });
    }
    const peer = await store.findUserById(peerId);
    if (!peer) {
      return res.status(404).json({ ok: false, error: "Peer not found" });
    }
    const msg = await store.sendPrivateMessage({
      senderId: req.user.id,
      receiverId: peerId,
      body,
    });
    return res.json({
      ok: true,
      message: {
        ...msg,
        sender_name: req.user.username,
        isSelf: true,
      },
    });
  })
);

// 6. Hackathons & Partner Finder (Free explore; login to post/join)
router.get(
  "/hackathons",
  asyncHandler(async (req, res) => {
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const skill = req.query.skill ? String(req.query.skill).trim() : "";

    const [hackathons, teams] = await Promise.all([
      store.listHackathons({ domain, search }),
      store.listHackathonTeams({ skill }),
    ]);

    res.render("hackathons", {
      pageTitle: "Hackathon Radar & Partner Finder",
      activeNav: "hackathons",
      hackathons,
      teams,
      domain,
      search,
      skill,
      posted: req.query.posted || "",
      joined: req.query.joined === "1",
    });
  })
);

router.post(
  "/hackathons",
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = req.body.title ? String(req.body.title).trim() : "";
    const organizer = req.body.organizer
      ? String(req.body.organizer).trim()
      : "";
    const mode = req.body.mode ? String(req.body.mode).trim() : "Online · Global";
    const domain = req.body.domain
      ? String(req.body.domain).trim()
      : "Open Innovation";
    const prize = req.body.prize ? String(req.body.prize).trim() : "";
    const deadline = req.body.deadline ? String(req.body.deadline).trim() : "";
    const eventDate = req.body.event_date
      ? String(req.body.event_date).trim()
      : "";
    const link = req.body.link ? String(req.body.link).trim() : "";
    const description = req.body.description
      ? String(req.body.description).trim()
      : "";

    if (!title) {
      return res.redirect("/hackathons");
    }

    await store.createHackathon({
      title,
      organizer,
      mode,
      domain,
      prize,
      deadline,
      eventDate,
      link,
      description,
      authorId: req.user.id,
    });
    return res.redirect("/hackathons?posted=hackathon");
  })
);

router.post(
  "/hackathons/teams",
  requireAuth,
  asyncHandler(async (req, res) => {
    const hackathonTitle = req.body.hackathon_title
      ? String(req.body.hackathon_title).trim()
      : "";
    const roleNeeded = req.body.role_needed
      ? String(req.body.role_needed).trim()
      : "";
    const mySkills = req.body.my_skills
      ? String(req.body.my_skills).trim()
      : req.user.skills || "";
    const timezone = req.body.timezone
      ? String(req.body.timezone).trim()
      : "Flexible";
    const contact = req.body.contact ? String(req.body.contact).trim() : "";
    const notes = req.body.notes ? String(req.body.notes).trim() : "";

    if (!hackathonTitle || !roleNeeded) {
      return res.redirect("/hackathons#partner-finder");
    }

    await store.createHackathonTeam({
      hackathonTitle,
      roleNeeded,
      mySkills,
      timezone,
      contact,
      notes,
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect("/hackathons?posted=team#partner-finder");
  })
);

router.post(
  "/hackathons/teams/:teamId/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const teamId = req.params.teamId;
    const team = await store.findHackathonTeamById(teamId);
    if (!team) {
      return res.status(404).send("Hackathon team not found");
    }
    const skills = req.body.skills
      ? String(req.body.skills).trim()
      : req.user.skills || "";
    const message = req.body.message
      ? String(req.body.message).trim()
      : "I would love to team up for this hackathon!";

    await store.createTeamJoinRequest({
      teamId,
      requesterId: req.user.id,
      requesterName: req.user.username,
      skills,
      message,
    });
    return res.redirect("/hackathons?joined=1#partner-finder");
  })
);

// 7. Startup Openings & Project Co-Builder Board (Free explore; login to post/apply)
router.get(
  "/startups",
  asyncHandler(async (req, res) => {
    const search = req.query.q ? String(req.query.q).trim() : "";
    const roleType = req.query.type ? String(req.query.type).trim() : "";

    const [startups, projects] = await Promise.all([
      store.listStartups({ search, roleType }),
      store.listProjects({ search }),
    ]);

    res.render("startups", {
      pageTitle: "Startup Openings & Co-Builder Projects",
      activeNav: "startups",
      startups,
      projects,
      search,
      roleType,
      posted: req.query.posted || "",
      applied: req.query.applied === "1",
    });
  })
);

router.post(
  "/startups",
  requireAuth,
  asyncHandler(async (req, res) => {
    const company = req.body.company ? String(req.body.company).trim() : "";
    const stage = req.body.stage
      ? String(req.body.stage).trim()
      : "Early Stage";
    const roleTitle = req.body.role_title
      ? String(req.body.role_title).trim()
      : "";
    const roleType = req.body.role_type
      ? String(req.body.role_type).trim()
      : "Internship · Remote";
    const compensation = req.body.compensation
      ? String(req.body.compensation).trim()
      : "";
    const skills = req.body.skills ? String(req.body.skills).trim() : "";
    const location = req.body.location
      ? String(req.body.location).trim()
      : "Remote";
    const applyUrl = req.body.apply_url ? String(req.body.apply_url).trim() : "";
    const description = req.body.description
      ? String(req.body.description).trim()
      : "";

    if (!company || !roleTitle) {
      return res.redirect("/startups");
    }

    await store.createStartup({
      company,
      stage,
      roleTitle,
      roleType,
      compensation,
      skills,
      location,
      applyUrl,
      description,
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect("/startups?posted=opening");
  })
);

router.post(
  "/startups/:startupId/apply",
  requireAuth,
  asyncHandler(async (req, res) => {
    const startupId = req.params.startupId;
    const startup = await store.findStartupById(startupId);
    if (!startup) {
      return res.status(404).send("Startup opening not found");
    }
    const note = req.body.note ? String(req.body.note).trim() : "";
    const portfolioUrl = req.body.portfolio_url
      ? String(req.body.portfolio_url).trim()
      : req.user.github_url || "";

    await store.createStartupApplication({
      startupId,
      applicantId: req.user.id,
      applicantName: req.user.username,
      applicantEmail: req.user.email,
      note,
      portfolioUrl,
    });
    return res.redirect("/startups?applied=1");
  })
);

router.post(
  "/projects",
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = req.body.title ? String(req.body.title).trim() : "";
    const stack = req.body.stack ? String(req.body.stack).trim() : "";
    const lookingFor = req.body.looking_for
      ? String(req.body.looking_for).trim()
      : "";
    const repoUrl = req.body.repo_url ? String(req.body.repo_url).trim() : "";
    const summary = req.body.summary ? String(req.body.summary).trim() : "";

    if (!title || !summary) {
      return res.redirect("/startups#projects");
    }

    await store.createProject({
      title,
      stack,
      lookingFor,
      repoUrl,
      summary,
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect("/startups?posted=project#projects");
  })
);

// 8. Mentors, Teachers & Research Guides (State + City/District filter, Free & Paid with 1st Session FREE)
router.get(
  "/mentors",
  asyncHandler(async (req, res) => {
    const domainGroup = req.query.group ? String(req.query.group).trim() : "";
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const state = req.query.state ? String(req.query.state).trim() : "";
    const city = req.query.city ? String(req.query.city).trim() : "";
    const serviceType = req.query.service
      ? String(req.query.service).trim()
      : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const [rawMentors, bookedIds] = await Promise.all([
      store.listMentors({
        domainGroup,
        domain,
        state,
        city,
        serviceType,
        search,
      }),
      req.user ? store.getStudentBookedMentorIds(req.user.id) : [],
    ]);

    const bookedSet = new Set(bookedIds);
    const activeFocus = req.focusTrack || "all";
    const applyMentorFocus =
      activeFocus !== "all" && !domainGroup && !domain && !search;
    const filteredRawMentors = applyMentorFocus
      ? rawMentors.filter((m) =>
          matchesFocus(activeFocus, m.domain, m.domain_group, m.headline, m.bio)
        )
      : rawMentors;
    const mentors = filteredRawMentors.map((m) => ({
      ...m,
      firstSessionAvailable: !bookedSet.has(m.id),
    }));

    let onlineFallbackMentors = [];
    if (mentors.length === 0 && (state || city || search || applyMentorFocus)) {
      const broadMentors = await store.listMentors({
        domainGroup,
        domain,
        serviceType,
      });
      onlineFallbackMentors = broadMentors
        .filter((m) =>
          /(online|remote|pan-india|any region)/i.test(
            `${m.state || ""} ${m.city || ""} ${m.availability || ""}`
          )
        )
        .filter(
          (m) =>
            !applyMentorFocus ||
            matchesFocus(activeFocus, m.domain, m.domain_group, m.headline, m.bio)
        )
        .slice(0, 4)
        .map((m) => ({
          ...m,
          firstSessionAvailable: !bookedSet.has(m.id),
        }));
    }

    res.render("mentors", {
      pageTitle: "Mentors, Teachers & Research Guides (1st Session Free)",
      activeNav: "mentors",
      domainGroups: DOMAIN_GROUPS,
      domains: LEARNING_DOMAINS,
      mentors,
      onlineFallbackMentors,
      domainGroup,
      domain,
      state,
      city,
      serviceType,
      search,
      registered: req.query.registered === "1",
      requested: req.query.requested === "1",
      trialType: req.query.trial || "",
    });
  })
);

router.post(
  "/mentors",
  requireAuth,
  asyncHandler(async (req, res) => {
    const name = req.body.name ? String(req.body.name).trim() : req.user.username;
    const mentorRole = req.body.mentor_role
      ? String(req.body.mentor_role).trim()
      : "Mentor";
    const headline = req.body.headline ? String(req.body.headline).trim() : "";
    const domainGroup = req.body.domain_group
      ? String(req.body.domain_group).trim()
      : "Technical";
    const domain = req.body.domain
      ? String(req.body.domain).trim()
      : "DSA & Coding Interviews";
    const state = req.body.state ? String(req.body.state).trim() : req.user.state || "";
    const city = req.body.city ? String(req.body.city).trim() : req.user.city || "";
    const country = req.body.country
      ? String(req.body.country).trim()
      : req.user.country || "India";
    const affiliation = req.body.affiliation
      ? String(req.body.affiliation).trim()
      : req.user.college || "";
    const serviceType = req.body.service_type
      ? String(req.body.service_type).trim()
      : "Free";
    const priceLabel = req.body.price_label
      ? String(req.body.price_label).trim()
      : "";
    const availability = req.body.availability
      ? String(req.body.availability).trim()
      : "";
    const topics = req.body.topics ? String(req.body.topics).trim() : "";
    const linkedinUrl = req.body.linkedin_url
      ? String(req.body.linkedin_url).trim()
      : req.user.linkedin_url || "";
    const bio = req.body.bio ? String(req.body.bio).trim() : "";

    if (!headline || !topics) {
      return res.redirect("/mentors");
    }

    await store.createMentor({
      userId: req.user.id,
      name,
      mentorRole,
      headline,
      domainGroup,
      domain,
      state,
      city,
      country,
      affiliation,
      serviceType,
      priceLabel,
      availability,
      topics,
      linkedinUrl,
      bio,
    });
    return res.redirect("/mentors?registered=1");
  })
);

router.post(
  "/mentors/:mentorId/request",
  requireAuth,
  asyncHandler(async (req, res) => {
    const mentorId = req.params.mentorId;
    const topic = req.body.topic ? String(req.body.topic).trim() : "";
    const message = req.body.message ? String(req.body.message).trim() : "";

    if (!topic) {
      return res.redirect("/mentors");
    }

    const booking = await store.createMentorshipRequest({
      mentorId,
      studentId: req.user.id,
      studentName: req.user.username,
      topic,
      message,
    });
    return res.redirect(
      `/mentors?requested=1&trial=${booking.is_free_trial ? "free" : "standard"}`
    );
  })
);

// 9. Learning Blogs (Free explore; login to write/comment)
router.get(
  "/blogs",
  asyncHandler(async (req, res) => {
    const category = req.query.cat ? String(req.query.cat).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const blogs = await store.listBlogs({ category, search });

    res.render("blogs", {
      pageTitle: "All-Domain Zero-to-Hero Learning Blogs",
      activeNav: "blogs",
      blogs,
      category,
      search,
    });
  })
);

router.post(
  "/blogs",
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = req.body.title ? String(req.body.title).trim() : "";
    const category = req.body.category
      ? String(req.body.category).trim()
      : "Tech Deep Dive";
    const tags = req.body.tags ? String(req.body.tags).trim() : "";
    const summary = req.body.summary ? String(req.body.summary).trim() : "";
    const content = req.body.content ? String(req.body.content).trim() : "";

    if (!title || !content) {
      return res.redirect("/blogs");
    }

    const words = content.split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(2, Math.ceil(words / 180));
    const blog = await store.createBlog({
      title,
      category,
      readTime: `${minutes} min read`,
      tags,
      summary: summary || content.slice(0, 140),
      content,
      authorId: req.user.id,
      authorName: req.user.username,
    });

    return res.redirect(`/blogs/${encodeURIComponent(blog.id)}`);
  })
);

router.get(
  "/blogs/:id",
  asyncHandler(async (req, res) => {
    const blog = await store.findBlogById(req.params.id);
    if (!blog) {
      return res.status(404).send("Blog post not found");
    }
    const comments = await store.listComments("blog", blog.id);
    const paragraphs = String(blog.content || "")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    res.render("blog_detail", {
      pageTitle: blog.title,
      activeNav: "blogs",
      blog,
      paragraphs,
      comments,
      commentCount: comments.length,
    });
  })
);

router.post(
  "/blogs/:id/comments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const blogId = req.params.id;
    const blog = await store.findBlogById(blogId);
    if (!blog) {
      return res.status(404).send("Blog post not found");
    }
    const body = req.body.comment ? String(req.body.comment).trim() : "";
    if (body) {
      await store.createComment({
        targetType: "blog",
        targetId: blogId,
        authorId: req.user.id,
        authorName: req.user.username,
        body,
      });
    }
    return res.redirect(`/blogs/${encodeURIComponent(blogId)}#comments`);
  })
);

// 10. Personal Activity, Learning Analytics & Auto-Recommendations Dashboard (Login required)
router.get(
  "/dashboard",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [data, allResources, allMentors, allEvents] = await Promise.all([
      store.getUserDashboardData(req.user.id),
      store.listDomainResources({}),
      store.listMentors({}),
      store.listEvents({ userId: req.user.id }),
    ]);

    const recommendations = buildStudentRecommendations({
      user: req.user,
      dashboardData: data,
      allResources,
      allMentors,
      allEvents,
    });

    res.render("dashboard", {
      pageTitle: "My Zero-to-Hero Dashboard & Recommendations",
      activeNav: "dashboard",
      ...data,
      recommendations,
      overallProgress: recommendations.stats.roadmapPct,
      completedTrackSteps: recommendations.stats.completedTrackSteps,
      totalRoadmapSteps: recommendations.stats.totalRoadmapSteps,
    });
  })
);

router.get(
  "/api/recommendations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [data, allResources, allMentors, allEvents] = await Promise.all([
      store.getUserDashboardData(req.user.id),
      store.listDomainResources({}),
      store.listMentors({}),
      store.listEvents({ userId: req.user.id }),
    ]);
    const recommendations = buildStudentRecommendations({
      user: req.user,
      dashboardData: data,
      allResources,
      allMentors,
      allEvents,
    });
    return res.json({ ok: true, ...recommendations });
  })
);

// 11. Interactive JSON Actions (Login required)
router.post(
  "/api/upvotes",
  requireAuth,
  asyncHandler(async (req, res) => {
    const itemType = req.body.itemType ? String(req.body.itemType).trim() : "";
    const itemId = req.body.itemId ? String(req.body.itemId).trim() : "";
    if (!ALLOWED_UPVOTE_TYPES.has(itemType) || !itemId) {
      return res
        .status(400)
        .json({ ok: false, error: "Valid itemType and itemId are required" });
    }
    const result = await store.toggleUpvote(req.user.id, itemType, itemId);
    return res.json({ ok: true, ...result });
  })
);

router.post(
  "/api/bookmarks",
  requireAuth,
  asyncHandler(async (req, res) => {
    const itemType = req.body.itemType ? String(req.body.itemType).trim() : "";
    const itemId = req.body.itemId ? String(req.body.itemId).trim() : "";
    const title = req.body.title ? String(req.body.title).trim() : "";
    const url = req.body.url ? String(req.body.url).trim() : "";
    if (!itemType || !itemId) {
      return res
        .status(400)
        .json({ ok: false, error: "itemType and itemId are required" });
    }
    const result = await store.toggleBookmark(
      req.user.id,
      itemType,
      itemId,
      title,
      url
    );
    return res.json({ ok: true, ...result });
  })
);

// 11. Study Abroad Global Hub (Free explore; Login to ask Public/Private queries, answer & save checklist)
router.get(
  "/abroad",
  asyncHandler(async (req, res) => {
    const country = req.query.country ? String(req.query.country).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const [queries, abroadPeers, completedIds] = await Promise.all([
      store.listAbroadQueries({
        country,
        search,
        viewer: req.user || null,
      }),
      store.listPeers({
        studyAbroadCountry: country && country !== "All" ? country : "",
        excludeUserId: req.user ? req.user.id : "",
      }),
      req.user ? store.getRoadmapProgress(req.user.id) : [],
    ]);

    const completedSet = new Set(completedIds);
    const checklist = ABROAD_CHECKLIST.map((item) => ({
      ...item,
      done: completedSet.has(item.id),
    }));
    const destinations =
      country && country !== "All"
        ? ABROAD_COUNTRIES.filter(
            (c) => c.country.toLowerCase() === country.toLowerCase()
          )
        : ABROAD_COUNTRIES;
    const filteredAbroadPeers = abroadPeers.filter(
      (p) => Boolean(p.study_abroad_country) || (p.country && p.country !== "India")
    );

    return res.render("abroad", {
      pageTitle: "Study Abroad Global Hub — Universities, Visas & Peer Q&A",
      activeNav: "abroad",
      countries: ABROAD_COUNTRIES,
      destinations,
      queries,
      abroadPeers: filteredAbroadPeers,
      checklist,
      country,
      search,
      asked: req.query.asked === "1",
      answered: req.query.answered === "1",
    });
  })
);

router.post(
  "/abroad/queries",
  requireAuth,
  asyncHandler(async (req, res) => {
    const country = req.body.country ? String(req.body.country).trim() : "United States";
    const topic = req.body.topic ? String(req.body.topic).trim() : "Admissions & Visa";
    const title = req.body.title ? String(req.body.title).trim() : "";
    const body = req.body.body ? String(req.body.body).trim() : "";
    const visibility = req.body.visibility === "private" ? "private" : "public";

    if (!title || !body) {
      return res.redirect("/abroad");
    }

    await store.createAbroadQuery({
      country,
      topic,
      title,
      body,
      visibility,
      ownerId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect(`/abroad?country=${encodeURIComponent(country)}&asked=1`);
  })
);

router.post(
  "/abroad/queries/:id/answer",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = await store.findAbroadQueryById(req.params.id);
    if (!query) {
      return res.status(404).send("Study Abroad query not found");
    }
    const isMentor = /(mentor|teacher|coach|guide|alumni|professor)/i.test(
      req.user.role || ""
    );
    if (query.visibility === "private" && query.owner_id !== req.user.id && !isMentor) {
      return res.status(403).send("Only the author or a Mentor/Guide can answer private queries.");
    }

    const body = req.body.body ? String(req.body.body).trim() : "";
    if (!body) {
      return res.redirect("/abroad");
    }

    await store.createAbroadAnswer({
      queryId: query.id,
      authorId: req.user.id,
      authorName: req.user.username,
      body,
    });
    return res.redirect(`/abroad?country=${encodeURIComponent(query.country)}&answered=1`);
  })
);

// 12. Department & Campus Communities
router.get(
  "/communities",
  asyncHandler(async (req, res) => {
    const group = req.query.group ? String(req.query.group).trim() : "";
    let communities = await store.listCommunitiesSummary(
      req.user ? req.user.id : ""
    );
    const activeFocus = req.focusTrack || "all";
    if (group && group !== "All") {
      communities = communities.filter(
        (c) => c.domain_group.toLowerCase() === group.toLowerCase()
      );
    } else if (activeFocus !== "all") {
      communities = communities.filter((c) =>
        matchesFocus(activeFocus, c.name, c.domain_group, c.description)
      );
    }

    return res.render("communities", {
      pageTitle: "Department & Campus Communities",
      activeNav: "communities",
      domainGroups: DOMAIN_GROUPS,
      communities,
      group,
    });
  })
);

router.get(
  "/communities/:slug",
  asyncHandler(async (req, res) => {
    const summaryList = await store.listCommunitiesSummary(
      req.user ? req.user.id : ""
    );
    const community = summaryList.find((c) => c.slug === req.params.slug);
    if (!community) {
      return res.status(404).send("Community not found");
    }

    const posts = await store.listCommunityPosts({
      slug: community.slug,
      viewer: req.user || null,
      isMember: community.joined,
    });

    return res.render("community_detail", {
      pageTitle: `${community.name} — Community`,
      activeNav: "communities",
      community,
      posts,
      posted: req.query.posted === "1",
    });
  })
);

router.post(
  "/communities/:slug/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const community = DEPARTMENTS_LIST.find((d) => d.slug === req.params.slug);
    if (!community) {
      return res.status(404).send("Community not found");
    }
    await store.toggleCommunityMembership({
      slug: community.slug,
      userId: req.user.id,
    });
    const back = req.body.back === "list" ? "/communities" : `/communities/${community.slug}`;
    return res.redirect(back);
  })
);

router.post(
  "/communities/:slug/posts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const community = DEPARTMENTS_LIST.find((d) => d.slug === req.params.slug);
    if (!community) {
      return res.status(404).send("Community not found");
    }
    const title = req.body.title ? String(req.body.title).trim() : "";
    const body = req.body.body ? String(req.body.body).trim() : "";
    const postType = req.body.post_type ? String(req.body.post_type).trim() : "Discussion";
    const visibility = req.body.visibility === "members" ? "members" : "public";

    if (!title || !body) {
      return res.redirect(`/communities/${community.slug}`);
    }

    await store.createCommunityPost({
      slug: community.slug,
      title,
      body,
      postType,
      visibility,
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect(`/communities/${community.slug}?posted=1`);
  })
);

// 13. Competitive Exams Hub (GMAT, GRE, CAT, GATE, CA, CS, CFA, Law, UPSC/State PSC, PhD, Psychology, Medical)
router.get(
  "/exams",
  asyncHandler(async (req, res) => {
    const category = req.query.category ? String(req.query.category).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const [tips, resources, completedIds] = await Promise.all([
      store.listExamTips(),
      store.listDomainResources({}),
      req.user ? store.getRoadmapProgress(req.user.id) : [],
    ]);

    const completedSet = new Set(completedIds);
    const tipsByExam = {};
    for (const t of tips) {
      if (!tipsByExam[t.exam_id]) tipsByExam[t.exam_id] = [];
      tipsByExam[t.exam_id].push(t);
    }

    const activeFocus = req.focusTrack || "all";
    const applyExamFocus =
      activeFocus !== "all" && (!category || category === "All") && !search;

    const tracks = EXAM_TRACKS.filter((ex) => {
      const matchCat =
        !category ||
        category === "All" ||
        ex.category.toLowerCase() === category.toLowerCase();
      const matchSearch =
        !search ||
        `${ex.name} ${ex.short_name} ${ex.category} ${ex.audience} ${ex.syllabus_focus} ${ex.free_resources} ${ex.paid_options}`
          .toLowerCase()
          .includes(search.toLowerCase());
      const matchFocusTrack =
        !applyExamFocus ||
        matchesFocus(activeFocus, ex.name, ex.short_name, ex.category, ex.audience);
      return matchCat && matchSearch && matchFocusTrack;
    }).map((ex) => ({
      ...ex,
      stepId: `prep_${ex.id}`,
      done: completedSet.has(`prep_${ex.id}`),
      tips: tipsByExam[ex.id] || [],
    }));

    const examResources = resources.filter((r) =>
      /(gate|cat|gmat|gre|ca |cs |cfa|upsc|mpsc|law|clat|psych|medical|neet|usmle|phd)/i.test(
        `${r.domain} ${r.title}`
      )
    );

    return res.render("exams", {
      pageTitle: "Competitive Exams Hub — GMAT, GRE, CAT, GATE, CA/CS/CFA, Law, UPSC, PhD & Medical",
      activeNav: "exams",
      examCategories: EXAM_CATEGORIES,
      allExams: EXAM_TRACKS,
      tracks,
      examResources,
      category,
      search,
      added: req.query.added === "1",
    });
  })
);

router.post(
  "/exams/tips",
  requireAuth,
  asyncHandler(async (req, res) => {
    const examId = req.body.exam_id ? String(req.body.exam_id).trim() : "";
    const resourceTitle = req.body.resource_title
      ? String(req.body.resource_title).trim()
      : "";
    const resourceType = req.body.resource_type === "Paid" ? "Paid" : "Free";
    const url = req.body.url ? String(req.body.url).trim() : "";
    const note = req.body.note ? String(req.body.note).trim() : "";

    if (!examId || !resourceTitle) {
      return res.redirect("/exams");
    }

    await store.createExamTip({
      examId,
      authorId: req.user.id,
      authorName: req.user.username,
      resourceTitle,
      resourceType,
      url,
      note,
    });
    return res.redirect("/exams?added=1");
  })
);

// 14. Campus & Student Events Organizing Hub
router.get(
  "/events",
  asyncHandler(async (req, res) => {
    const category = req.query.category ? String(req.query.category).trim() : "";
    const mode = req.query.mode ? String(req.query.mode).trim() : "";
    const state = req.query.state ? String(req.query.state).trim() : "";
    const city = req.query.city ? String(req.query.city).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const rawEvents = await store.listEvents({
      category,
      mode,
      state,
      city,
      search,
      userId: req.user ? req.user.id : "",
    });
    const activeFocus = req.focusTrack || "all";
    const events =
      activeFocus !== "all" && !category && !search
        ? rawEvents.filter((ev) =>
            matchesFocus(activeFocus, ev.category, ev.title, ev.description)
          )
        : rawEvents;

    return res.render("events", {
      pageTitle: "Campus & Student Events — Organize, Join & RSVP",
      activeNav: "events",
      eventCategories: EVENT_CATEGORIES,
      events,
      category,
      mode,
      state,
      city,
      search,
      created: req.query.created === "1",
      rsvped: req.query.rsvped === "1",
    });
  })
);

router.post(
  "/events",
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = req.body.title ? String(req.body.title).trim() : "";
    const category = req.body.category
      ? String(req.body.category).trim()
      : EVENT_CATEGORIES[0];
    const mode = req.body.mode ? String(req.body.mode).trim() : "Hybrid";
    const state = req.body.state ? String(req.body.state).trim() : "";
    const city = req.body.city ? String(req.body.city).trim() : "";
    const eventDate = req.body.event_date ? String(req.body.event_date).trim() : "";
    const timeSlot = req.body.time_slot ? String(req.body.time_slot).trim() : "";
    const capacity = req.body.capacity ? Number(req.body.capacity) : 100;
    const externalLink = req.body.external_link
      ? String(req.body.external_link).trim()
      : "";
    const description = req.body.description
      ? String(req.body.description).trim()
      : "";

    if (!title || !description) {
      return res.redirect("/events");
    }

    await store.createEvent({
      title,
      category,
      organizerId: req.user.id,
      organizerName: req.user.username,
      mode,
      state,
      city,
      eventDate,
      timeSlot,
      capacity,
      externalLink,
      description,
    });
    return res.redirect("/events?created=1");
  })
);

router.post(
  "/events/:id/rsvp",
  requireAuth,
  asyncHandler(async (req, res) => {
    await store.toggleEventRsvp({
      eventId: req.params.id,
      userId: req.user.id,
    });
    return res.redirect("/events?rsvped=1");
  })
);

// 15. Mental Health & Wellbeing Support Chatbot (Confidential Exploration + Private Journal)
router.get(
  "/wellness",
  asyncHandler(async (req, res) => {
    const checkins = req.user
      ? await store.listWellnessCheckins(req.user.id)
      : [];

    return res.render("wellness", {
      pageTitle: "Mental Wellbeing & Support Companion — Campus Mind",
      activeNav: "wellness",
      helplines: WELLNESS_HELPLINES,
      checkins,
      savedCheckin: req.query.saved === "1",
    });
  })
);

router.post(
  "/api/wellness/chat",
  asyncHandler(async (req, res) => {
    if (!checkAiRateLimit(req)) {
      return res.status(429).json({
        ok: false,
        reply: "Please pause a few minutes before sending more chat messages.",
      });
    }
    const message = req.body && req.body.message ? String(req.body.message) : "";
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const response = await askWellbeingCompanion(message, history);
    return res.json({ ok: true, ...response });
  })
);

router.post(
  "/wellness/checkin",
  requireAuth,
  asyncHandler(async (req, res) => {
    const mood = req.body.mood ? String(req.body.mood).trim() : "Balanced";
    const energyLevel = req.body.energy_level
      ? Number(req.body.energy_level)
      : 3;
    const note = req.body.note ? String(req.body.note).trim() : "";

    await store.createWellnessCheckin({
      userId: req.user.id,
      mood,
      energyLevel,
      note,
    });
    return res.redirect("/wellness?saved=1");
  })
);

// 16. Regional & National Notifications Hub + Gemini Grounded Study Advisor
router.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const category = req.query.category ? String(req.query.category).trim() : "";
    const region = req.query.region ? String(req.query.region).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const rawNotifications = await store.listNotifications({
      category,
      region,
      search,
    });
    const activeFocus = req.focusTrack || "all";
    const notifications =
      activeFocus !== "all" && !category && !search
        ? rawNotifications.filter(
            (n) =>
              /all streams/i.test(String(n.stream || "")) ||
              matchesFocus(activeFocus, n.stream, n.title, n.summary, n.category)
          )
        : rawNotifications;

    return res.render("notifications", {
      pageTitle: "Notifications Hub — Exam, Scholarship & Regional Alerts",
      activeNav: "notifications",
      notificationCategories: NOTIFICATION_CATEGORIES,
      domains: LEARNING_DOMAINS,
      notifications,
      category,
      region,
      search,
      posted: req.query.posted === "1",
    });
  })
);

router.post(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const category = req.body.category
      ? String(req.body.category).trim()
      : "Exam Alert";
    const region = req.body.region ? String(req.body.region).trim() : "All India";
    const stream = req.body.stream ? String(req.body.stream).trim() : "All Streams";
    const title = req.body.title ? String(req.body.title).trim() : "";
    const deadline = req.body.deadline ? String(req.body.deadline).trim() : "";
    const summary = req.body.summary ? String(req.body.summary).trim() : "";
    const officialUrl = req.body.official_url
      ? String(req.body.official_url).trim()
      : "";

    if (!title) {
      return res.redirect("/notifications");
    }

    await store.createNotification({
      category,
      region,
      stream,
      title,
      deadline,
      summary,
      officialUrl,
      sourceType: "Community Alert",
      authorId: req.user.id,
      authorName: req.user.username,
    });
    return res.redirect("/notifications?posted=1");
  })
);

router.post(
  "/api/ai/study-guide",
  asyncHandler(async (req, res) => {
    if (!checkAiRateLimit(req)) {
      return res.status(429).json({
        ok: false,
        error: "Too many AI requests right now. Please wait a minute and retry.",
      });
    }
    const region = req.body?.region ? String(req.body.region).trim() : "All India";
    const stream = req.body?.stream ? String(req.body.stream).trim() : "All Streams";
    const language = req.body?.language
      ? String(req.body.language).trim()
      : "English";
    const query = req.body?.query ? String(req.body.query).trim() : "";
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    const result = await askRegionalStudyGuide(
      { region, stream, language, query, history },
      store
    );
    return res.json(result);
  })
);

function sanitizeFocusRedirect(rawNext) {
  if (
    typeof rawNext === "string" &&
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//")
  ) {
    return rawNext;
  }
  return "/";
}

// 17. Anti-Distraction Focus Track Switcher
router.get(
  "/focus",
  asyncHandler(async (req, res) => {
    const requested = req.query.track ? String(req.query.track).trim() : "all";
    const focusKey = FOCUS_TRACKS.some((f) => f.key === requested)
      ? requested
      : "all";
    setFocusCookie(res, focusKey);
    if (req.user) {
      try {
        await store.updateUserFocusTrack(req.user.id, focusKey);
      } catch (err) {
        // Ignore if test stub omits optional focus helper
      }
    }
    return res.redirect(sanitizeFocusRedirect(req.query.next));
  })
);

router.post(
  "/focus",
  asyncHandler(async (req, res) => {
    const requested = req.body.focus_track
      ? String(req.body.focus_track).trim()
      : "all";
    const focusKey = FOCUS_TRACKS.some((f) => f.key === requested)
      ? requested
      : "all";
    setFocusCookie(res, focusKey);
    if (req.user) {
      try {
        await store.updateUserFocusTrack(req.user.id, focusKey);
      } catch (err) {
        // Ignore if test stub omits optional focus helper
      }
    }
    return res.redirect(sanitizeFocusRedirect(req.body.next));
  })
);

// 18. All-Department Free Practice Arena & Plan Analyzer
function buildPracticeAnalyzer(mergedProblems, trackFilter) {
  const scopedProblems =
    trackFilter && trackFilter !== "all"
      ? mergedProblems.filter((p) => p.track === trackFilter)
      : mergedProblems;

  const solvedCount = scopedProblems.filter((p) => p.status === "solved").length;
  const attemptedCount = scopedProblems.filter((p) => p.status === "attempted").length;
  const pendingCount = scopedProblems.filter((p) => p.status === "pending").length;
  const totalCount = scopedProblems.length;
  const completionPct =
    totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

  const countDiff = (diff) => {
    const subset = scopedProblems.filter((p) => p.difficulty === diff);
    return {
      total: subset.length,
      solved: subset.filter((p) => p.status === "solved").length,
    };
  };
  const foundation = countDiff("Foundation");
  const medium = countDiff("Medium");
  const challenge = countDiff("Challenge");

  const focusLabelMap = new Map(FOCUS_TRACKS.map((f) => [f.key, f.shortLabel || f.label]));
  const trackStats = FOCUS_TRACKS.filter((f) => f.key !== "all").map((f) => {
    const rows = mergedProblems.filter((p) => p.track === f.key);
    const sCount = rows.filter((p) => p.status === "solved").length;
    const aCount = rows.filter((p) => p.status === "attempted").length;
    return {
      key: f.key,
      label: f.shortLabel || f.label,
      total: rows.length,
      solved: sCount,
      attempted: aCount,
      pct: rows.length > 0 ? Math.round((sCount / rows.length) * 100) : 0,
    };
  });

  const sortedByWeakest = [...scopedProblems]
    .filter((p) => p.status !== "solved")
    .sort((a, b) => {
      const rank = { Foundation: 1, Medium: 2, Challenge: 3 };
      return (rank[a.difficulty] || 9) - (rank[b.difficulty] || 9);
    });
  const recommendedNext = sortedByWeakest[0] || null;

  const weakestTrack =
    [...trackStats]
      .filter((t) => !trackFilter || trackFilter === "all" || t.key === trackFilter)
      .sort((a, b) => a.pct - b.pct || b.total - a.total)[0] || null;

  let verdict = "Start your first drill to unlock personalized pace analysis.";
  if (completionPct >= 80) {
    verdict = "Strong momentum — tackle Challenge drills & timed mock exams next.";
  } else if (solvedCount > 0 || attemptedCount > 0) {
    verdict = `Good consistency! Complete ${pendingCount} remaining ${
      trackFilter !== "all" ? focusLabelMap.get(trackFilter) || "" : ""
    } drills starting from ${recommendedNext ? recommendedNext.title : "Foundation fundamentals"}.`;
  }

  return {
    totalCount,
    solvedCount,
    attemptedCount,
    pendingCount,
    completionPct,
    foundation,
    medium,
    challenge,
    trackStats,
    weakestTrack,
    recommendedNext,
    verdict,
  };
}

router.get(
  "/practice",
  asyncHandler(async (req, res) => {
    const activeFocus = req.focusTrack || "all";
    const explicitTrack =
      typeof req.query.track === "string" ? req.query.track.trim() : "";
    const trackFilter =
      explicitTrack || (activeFocus !== "all" ? activeFocus : "all");
    const difficulty = req.query.difficulty
      ? String(req.query.difficulty).trim()
      : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    let progressRows = [];
    if (req.user) {
      try {
        progressRows = (await store.getPracticeProgress(req.user.id)) || [];
      } catch (err) {
        progressRows = [];
      }
    }

    const progressMap = {};
    for (const row of progressRows) {
      progressMap[row.problem_id] = {
        status: row.status || "pending",
        note: row.note || "",
        updated_at: row.updated_at || null,
      };
    }

    const focusLabelMap = new Map(FOCUS_TRACKS.map((f) => [f.key, f.shortLabel || f.label]));
    const mergedProblems = STARTER_PRACTICE_PROBLEMS.map((p) => {
      const saved = progressMap[p.id];
      const status = saved ? saved.status : "pending";
      return {
        ...p,
        focusLabel: focusLabelMap.get(p.track) || p.department,
        status,
        note: saved ? saved.note : "",
        isSolved: status === "solved",
        isAttempted: status === "attempted",
        isPending: status === "pending",
      };
    });

    const filteredProblems = mergedProblems.filter((p) => {
      const matchTrack =
        !trackFilter ||
        trackFilter === "all" ||
        p.track === trackFilter ||
        matchesFocus(trackFilter, p.track, p.department, p.title);
      const matchDiff =
        !difficulty ||
        difficulty === "All" ||
        p.difficulty.toLowerCase() === difficulty.toLowerCase();
      const matchSearch =
        !search ||
        `${p.title} ${p.department} ${p.topic} ${p.prompt} ${p.difficulty}`
          .toLowerCase()
          .includes(search.toLowerCase());
      return matchTrack && matchDiff && matchSearch;
    });

    const filteredPlatforms = PRACTICE_PLATFORMS.filter((pl) => {
      const matchTrack =
        !trackFilter ||
        trackFilter === "all" ||
        pl.track === trackFilter ||
        matchesFocus(trackFilter, pl.track, pl.department, pl.name, pl.focus);
      const matchSearch =
        !search ||
        `${pl.name} ${pl.department} ${pl.summary} ${pl.focus}`
          .toLowerCase()
          .includes(search.toLowerCase());
      return matchTrack && matchSearch;
    });

    const analyzer = buildPracticeAnalyzer(mergedProblems, trackFilter);

    return res.render("practice", {
      pageTitle: "All-Department Free Practice Arena & Plan Analyzer",
      activeNav: "practice",
      practiceTracks: FOCUS_TRACKS,
      problems: filteredProblems,
      platforms: filteredPlatforms,
      trackFilter,
      difficulty,
      search,
      analyzer,
      progressMap,
    });
  })
);

router.post(
  "/api/practice/track",
  requireAuth,
  asyncHandler(async (req, res) => {
    const problemId = req.body.problemId
      ? String(req.body.problemId).trim()
      : "";
    const status = req.body.status ? String(req.body.status).trim() : "attempted";
    const note = req.body.note ? String(req.body.note).trim() : "";

    const validProblem = STARTER_PRACTICE_PROBLEMS.some((p) => p.id === problemId);
    const validStatus = ["pending", "attempted", "solved"].includes(status);

    if (!validProblem || !validStatus) {
      return res.status(400).json({
        ok: false,
        error: "Valid problemId and status (pending/attempted/solved) are required.",
      });
    }

    const result = await store.upsertPracticeProgress({
      userId: req.user.id,
      problemId,
      status,
      note,
    });

    return res.json({
      ok: true,
      ...result,
    });
  })
);

// 19. PrepKit-Style Study Notebooks, Quick Notes & Prep Tools
router.get(
  "/prep",
  asyncHandler(async (req, res) => {
    const activeFocus = req.focusTrack || "all";
    let completedIds = [];
    if (req.user) {
      try {
        completedIds = (await store.getRoadmapProgress(req.user.id)) || [];
      } catch (err) {
        completedIds = [];
      }
    }
    const completedSet = new Set(completedIds);

    const rawSubjects =
      activeFocus !== "all"
        ? PREP_SUBJECTS.filter((s) => s.track === activeFocus)
        : PREP_SUBJECTS;
    const subjectsList = rawSubjects.length ? rawSubjects : PREP_SUBJECTS;

    const subjects = subjectsList.map((subj) => {
      const topicIds = subj.sections.flatMap((sec) =>
        sec.topics.map((t) => t.id)
      );
      const totalTopics = topicIds.length;
      const doneCount = topicIds.filter((id) => completedSet.has(id)).length;
      const pct = totalTopics > 0 ? Math.round((doneCount / totalTopics) * 100) : 0;
      return {
        ...subj,
        totalTopics,
        notesCount: subj.quickNotes.length,
        doneCount,
        pct,
        topicIdsJson: JSON.stringify(topicIds),
      };
    });

    return res.render("prep_hub", {
      pageTitle: "Study Notebooks, Syllabus & Quick Notes",
      activeNav: "prep",
      prepSteps: PREP_STEPS,
      prepPaths: PREP_PATHS,
      subjects,
    });
  })
);

router.get(
  "/prep/:slug",
  asyncHandler(async (req, res) => {
    const slug = req.params.slug ? String(req.params.slug).trim() : "";
    const rawSubject = PREP_SUBJECTS.find((s) => s.slug === slug);
    if (!rawSubject) {
      return res.status(404).send("Study notebook not found");
    }

    let completedIds = [];
    if (req.user) {
      try {
        completedIds = (await store.getRoadmapProgress(req.user.id)) || [];
      } catch (err) {
        completedIds = [];
      }
    }
    const completedSet = new Set(completedIds);

    let totalTopics = 0;
    let doneCount = 0;
    const sections = rawSubject.sections.map((sec) => {
      const topics = sec.topics.map((t) => {
        totalTopics += 1;
        const done = completedSet.has(t.id);
        if (done) doneCount += 1;
        return { ...t, done };
      });
      return { ...sec, topics };
    });

    const pct = totalTopics > 0 ? Math.round((doneCount / totalTopics) * 100) : 0;

    return res.render("prep_subject", {
      pageTitle: `${rawSubject.title} — Study Notebook`,
      activeNav: "prep",
      subject: {
        ...rawSubject,
        sections,
      },
      totalTopics,
      doneCount,
      pct,
    });
  })
);

router.get("/tools", (req, res) => {
  return res.render("prep_tools", {
    pageTitle: "Student Prep Tools — Study Planner, Offer Comparer & CTC Calculator",
    activeNav: "tools",
  });
});

router.get("/api/search-index", (req, res) => {
  const items = [
    { type: "AI Copilot", title: "VishwaAI Study Tutor & Domain Copilot", sub: "Multi-Turn RAG Assistant", url: "/ai-tutor" },
    { type: "Notebook", title: "All Study Notebooks & Syllabi", sub: "Structured PrepKit Hub", url: "/prep" },
    { type: "Tools", title: "Study Planner, Offer Comparer & CTC Calculator", sub: "Interactive Planning Suite", url: "/tools" },
    { type: "Practice", title: "Free Practice Arena & Plan Analyzer", sub: "15 Cross-Department Drills + Free Platforms", url: "/practice" },
    { type: "Exams", title: "Competitive Exams Hub (GMAT/GRE/CAT/GATE/CA/UPSC/USMLE)", sub: "14 Exam Tracks", url: "/exams" },
    { type: "Alerts", title: "Notifications, Scholarships & Gemini Concierge", sub: "All-India + Regional Guidance", url: "/notifications" },
    { type: "Mentors", title: "Mentors & Research Guides (1st Session Free)", sub: "State, District & Pan-India Online", url: "/mentors" },
    { type: "Wellbeing", title: "Mental Wellbeing Companion & Tele-MANAS", sub: "Confidential Student Support", url: "/wellness" },
    ...PREP_SUBJECTS.map((s) => ({
      type: "Subject Notebook",
      title: s.title,
      sub: `${s.category} · Quick Notes & Syllabus`,
      url: `/prep/${s.slug}`,
    })),
    ...EXAM_TRACKS.map((e) => ({
      type: "Exam Track",
      title: `${e.short_name} — ${e.name}`,
      sub: e.category,
      url: `/exams?q=${encodeURIComponent(e.short_name)}`,
    })),
    ...STARTER_PRACTICE_PROBLEMS.map((p) => ({
      type: "Practice Drill",
      title: p.title,
      sub: `${p.department} · ${p.difficulty}`,
      url: `/practice#${p.id}`,
    })),
  ];
  return res.json({ ok: true, items });
});

// 20. Interactive VishwaAI Study Tutor Chatbox & Multi-Turn Copilot API
router.get("/ai-tutor", (req, res) => {
  return res.render("ai_tutor", {
    pageTitle: "VishwaAI Study Tutor & Domain Copilot",
    activeNav: "aitutor",
    domains: LEARNING_DOMAINS,
  });
});

router.post(
  "/api/ai/chat",
  asyncHandler(async (req, res) => {
    if (!checkAiRateLimit(req)) {
      return res.status(429).json({
        ok: false,
        error: "Too many AI chat requests right now. Please wait a minute and retry.",
      });
    }
    const query = req.body?.query ? String(req.body.query).trim() : "";
    const stream = req.body?.stream
      ? String(req.body.stream).trim()
      : req.focusTrack && req.focusTrack !== "all"
      ? req.focusTrack
      : "All Streams";
    const region = req.body?.region ? String(req.body.region).trim() : "All India";
    const language = req.body?.language ? String(req.body.language).trim() : "English";
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!query) {
      return res.status(400).json({ ok: false, error: "Please enter a question." });
    }

    const result = await askRegionalStudyGuide(
      { region, stream, language, query, history },
      store
    );
    return res.json(result);
  })
);

module.exports = router;
