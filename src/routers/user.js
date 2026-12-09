const express = require("express");
const router = new express.Router();
const bcrypt = require("bcryptjs");
const { sortByQuestions, sortByAnswers } = require("../functions/sortMethods");
const store = require("../db/store");
const {
  QNA_CATEGORIES,
  LEARNING_DOMAINS,
  ABROAD_COUNTRIES,
  FOCUS_TRACKS,
} = require("../db/seedData");
const {
  setAuthCookie,
  clearAuthCookie,
  signUserToken,
  requireAuth,
  setFocusCookie,
} = require("../middleware/auth");

function isValidId(id) {
  return typeof id === "string" && /^[a-z0-9_-]{3,64}$/i.test(id);
}

function isMentorOrGuideRole(role) {
  return /(mentor|teacher|coach|guide|alumni|professor)/i.test(String(role || ""));
}

function sanitizeRedirectTarget(rawNext, fallback) {
  if (
    typeof rawNext === "string" &&
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//")
  ) {
    return rawNext;
  }
  return fallback;
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseReferer(req) {
  if (!req.headers.referer) return null;
  try {
    return new URL(req.headers.referer);
  } catch (err) {
    return null;
  }
}

function decodeCategory(raw) {
  if (!raw) return "";
  const value = String(raw);
  try {
    return decodeURIComponent(value).trim();
  } catch (err) {
    return value.replace(/%20/g, " ").trim();
  }
}

function extractUserIdFromPath(pathname, prefix) {
  if (!pathname || !pathname.startsWith(prefix + "/")) {
    return "";
  }
  const rest = pathname.slice(prefix.length + 1);
  return rest.split("/")[0] || "";
}

function getLeaderboards(users) {
  const usersByQuestions = [...users].sort(sortByQuestions).reverse();
  const usersByAnswers = [...users].sort(sortByAnswers).reverse();
  const usersByXp = [...users].sort((a, b) => (b.xp || 0) - (a.xp || 0));
  const stoppingIndex = Math.min(users.length, 5);
  const most_questions_asked = [];
  const most_answers_given = [];
  const top_xp_leaders = [];

  for (let i = 0; i < stoppingIndex; i++) {
    most_questions_asked.push({
      id: usersByQuestions[i].id,
      username: usersByQuestions[i].username,
      count: usersByQuestions[i].question_count || 0,
      index: i + 1,
    });
    most_answers_given.push({
      id: usersByAnswers[i].id,
      username: usersByAnswers[i].username,
      count: usersByAnswers[i].answer_count || 0,
      index: i + 1,
    });
    top_xp_leaders.push({
      id: usersByXp[i].id,
      username: usersByXp[i].username,
      xp: usersByXp[i].xp || 0,
      index: i + 1,
    });
  }

  return { most_questions_asked, most_answers_given, top_xp_leaders };
}

async function resolveActiveUserId(req, paramUserId) {
  if (req.user && req.user.id) {
    return req.user.id;
  }
  if (paramUserId && isValidId(paramUserId)) {
    return paramUserId;
  }
  return "";
}

async function renderQuestionsPage(req, res, { paramUserId = "" }) {
  const category = decodeCategory(req.query.cat);
  const activeUserId = await resolveActiveUserId(req, paramUserId);

  if (!category) {
    return res.redirect(
      activeUserId ? `/cards/${encodeURIComponent(activeUserId)}` : "/cards"
    );
  }

  const [questions, users] = await Promise.all([
    store.findQuestionsByCategory(category, req.user || null),
    store.listUsers(),
  ]);

  const canInteract = Boolean(activeUserId);
  const disabled = canInteract ? "" : "disabled";
  const { most_questions_asked, most_answers_given, top_xp_leaders } =
    getLeaderboards(users);
  const questions_arr = questions.map((question, idx) => ({
    q_id: question.id,
    q_txt: question.question,
    author_name: question.author_name || "Community",
    visibility: question.visibility || "public",
    isPrivate: question.visibility === "private",
    answer_count: Number(question.answer_count || 0),
    index: idx + 1,
    disabled,
  }));

  return res.render("questions", {
    pageTitle: `${category} Q&A`,
    activeNav: "qna",
    title: category,
    disabled,
    canInteract,
    questions_arr,
    categories: QNA_CATEGORIES,
    most_questions_asked,
    most_answers_given,
    top_xp_leaders,
    userId: activeUserId,
  });
}

async function renderAnswersPage(req, res, { paramUserId = "" }) {
  const qId = req.query.q_id ? String(req.query.q_id).trim() : "";
  if (!isValidId(qId)) {
    return res.status(400).send("Invalid question ID");
  }

  const question = await store.findQuestionById(qId);
  if (!question) {
    return res.status(404).send("Question not found");
  }

  const isPrivateQuestion = question.visibility === "private";
  const viewerIsOwner = Boolean(req.user && question.owner_id === req.user.id);
  const viewerIsMentor = Boolean(req.user && isMentorOrGuideRole(req.user.role));
  if (isPrivateQuestion && !viewerIsOwner && !viewerIsMentor) {
    return res
      .status(403)
      .send("This question is private and visible only to the author and mentors.");
  }

  const activeUserId = await resolveActiveUserId(req, paramUserId);
  const canInteract = Boolean(activeUserId);
  const disabled = canInteract ? "" : "disabled";
  const answers_list = await store.findAnswersByQuestion(qId);

  return res.render("answers", {
    pageTitle: question.question,
    activeNav: "qna",
    disabled,
    canInteract,
    q_txt: question.question,
    author_name: question.author_name || "Community",
    visibility: question.visibility || "public",
    isPrivate: isPrivateQuestion,
    answers_list,
    no_of_answers: answers_list.length,
    q_id: qId,
    userId: activeUserId,
    category: decodeCategory(req.query.cat) || question.category || "",
  });
}

const HOME_ECOSYSTEM_CARDS = [
  {
    id: "card_prep",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-blue",
    badge: "PrepKit Notebooks",
    title: "Study Notebooks, Syllabi & Quick Notes",
    description:
      "Clean 3-tab subject workspaces combining tickable syllabi, pre-exam revision quick notes, and study planner tools across all disciplines.",
    url: "/prep",
  },
  {
    id: "card_tools",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-purple",
    badge: "Calculators & Planner",
    title: "Prep Tools: Study Planner, Offer & CTC",
    description:
      "Generate weekly hour-by-hour prep schedules, compare job offers or fellowships in any currency, and estimate India CTC to monthly in-hand pay.",
    url: "/tools",
  },
  {
    id: "card_practice",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-green",
    badge: "Practice + Analyzer",
    title: "Free Practice Arena & Plan Tracker",
    description:
      "Daily hands-on drills across Coding/GATE, UI/UX Case Prompts, CA/CFA Valuation, UPSC & Law Mains, Clinical OSCE & Research Critique — with self-tracking and plan analysis.",
    url: "/practice",
  },
  {
    id: "card_exams",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-blue",
    badge: "GMAT · GRE · GATE · UPSC · Med",
    title: "Global & National Competitive Exams",
    description:
      "Structured syllabi, free official modules & paid coaching options for GMAT, GRE, CAT, GATE, CA, CS, CFA, Law, UPSC/State PSC, PhD, Psychology & Medical.",
    url: "/exams",
  },
  {
    id: "card_placement",
    tracks: ["tech", "design", "finance"],
    pillClass: "pill-green",
    badge: "Placement Series",
    title: "Zero-to-Hero Roadmaps & Interview Vault",
    description:
      "Interactive progress checklists for DSA, Full-Stack, AI/ML, Finance & Research + real peer interview experiences and resume checklist.",
    url: "/placement",
  },
  {
    id: "card_resources",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-blue",
    badge: "YouTube + Free + Paid",
    title: "Domain Video & Course Library",
    description:
      "Embedded playable YouTube tutorials, complete free websites, and top paid courses across Tech, Design, Finance & Non-Tech.",
    url: "/resources",
  },
  {
    id: "card_notifications",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-purple",
    badge: "Gemini AI + Alerts",
    title: "Live Notifications, Scholarships & Regional AI",
    description:
      "National/State scholarships (NSP, MahaDBT), SWAYAM/NDLI/e-PG Pathshala links, exam notifications & Gemini regional study concierge.",
    url: "/notifications",
  },
  {
    id: "card_mentors",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-amber",
    badge: "1st Session FREE",
    title: "Mentors, Teachers & Research Guides",
    description:
      "Mentors & teachers self-register with free or paid services (1st session free for every student). Filter by State & District or connect Online.",
    url: "/mentors",
  },
  {
    id: "card_hackathons",
    tracks: ["tech", "design"],
    pillClass: "pill-blue",
    badge: "Hackathons",
    title: "Hackathon Radar & Partner Finder",
    description:
      "Track global and campus hackathons, discover prizes & deadlines, and match with frontend, backend, ML, and design teammates.",
    url: "/hackathons",
  },
  {
    id: "card_startups",
    tracks: ["tech", "design", "finance"],
    pillClass: "pill-purple",
    badge: "Startups & Projects",
    title: "Startup Openings & Co-Builder Showcase",
    description:
      "Early-stage startups post internships and campus roles while students showcase side projects and recruit co-builders.",
    url: "/startups",
  },
  {
    id: "card_blogs",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-blue",
    badge: "Knowledge Sharing",
    title: "Student Learning & Campus Blogs",
    description:
      "Read and publish practical study playbooks, case breakdowns, research guides, and first-year campus survival tips.",
    url: "/blogs",
  },
  {
    id: "card_qna",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-green",
    badge: "Community Q&A",
    title: "Campus Life, Hostel, Mess & Tech Q&A",
    description:
      "Ask and answer questions across departments, placements, exams, hostel, and campus life with live XP leaderboards.",
    url: "/cards",
  },
  {
    id: "card_abroad",
    tracks: ["phd-abroad", "tech", "finance", "medical-psych", "law-civil"],
    pillClass: "pill-purple",
    badge: "Global Admissions & Visas",
    title: "Study Abroad Global Hub",
    description:
      "Explore USA, UK, Germany, Canada & 7 countries, university tiers, scholarships, visa checklists, and peer/mentor Q&A (Public or Private).",
    url: "/abroad",
  },
  {
    id: "card_communities",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-green",
    badge: "Department Chapters",
    title: "Department & Campus Communities",
    description:
      "Join CSE/IT, Design, Finance/CA, Law/Civil, Medical/Psychology & Study Abroad circles to collaborate with peers and mentors.",
    url: "/communities",
  },
  {
    id: "card_govjobs",
    tracks: ["law-civil", "tech", "finance", "medical-psych"],
    pillClass: "pill-amber",
    badge: "Country-Wise Portals",
    title: "Global Government & PSU Jobs",
    description:
      "Browse verified civil, engineering, research, finance, and public service openings across India, US, UK, Canada, Germany, Australia, Singapore & UN.",
    url: "/gov-jobs",
  },
  {
    id: "card_people",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-purple",
    badge: "District & Global Connect",
    title: "State/District Peers, LinkedIn & Private Chat",
    description:
      "Select your State & District (e.g. Maharashtra → Pune) to connect locally, link via LinkedIn, and chat privately 1-on-1.",
    url: "/people",
  },
  {
    id: "card_events",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-green",
    badge: "Campus Life & Hosting",
    title: "Student Events & Seminar Organizing",
    description:
      "Host college workshops, fests, moot courts, or study circles, track live capacity & RSVPs, and discover events in your district or online.",
    url: "/events",
  },
  {
    id: "card_wellness",
    tracks: ["tech", "design", "finance", "law-civil", "medical-psych", "phd-abroad"],
    pillClass: "pill-amber",
    badge: "Confidential Care",
    title: "Mental Wellbeing Support Companion",
    description:
      "Supportive exam-stress chatbot, guided 4-4-4-4 box breathing timer, private mood check-ins, and verified 24/7 India & global crisis helplines.",
    url: "/wellness",
  },
];

// Public Free Exploration Landing Page
router.get(
  "/",
  asyncHandler(async (req, res) => {
    let stats = {
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 5,
      blogs: 4,
      members: 0,
    };
    let featuredHackathons = [];

    if (store.isConfigured()) {
      try {
        const [s, h] = await Promise.all([
          store.getEcosystemStats(),
          store.listHackathons(),
        ]);
        stats = s;
        featuredHackathons = h.slice(0, 3);
      } catch (err) {
        // Allow landing page to render smoothly
      }
    }

    const activeFocus = req.focusTrack || "all";
    const homeCards =
      activeFocus === "all"
        ? HOME_ECOSYSTEM_CARDS
        : HOME_ECOSYSTEM_CARDS.filter((card) =>
            card.tracks.includes(activeFocus)
          );

    res.render("intro", {
      pageTitle: "VishwaConnect — All-Domain Zero to Hero Student Ecosystem",
      activeNav: "home",
      stats,
      featuredHackathons,
      homeCards,
      hiddenCardsCount: HOME_ECOSYSTEM_CARDS.length - homeCards.length,
      contactSent: req.query.contact === "sent",
    });
  })
);

router.post(
  "/contact",
  asyncHandler(async (req, res) => {
    const firstName = req.body.fname ? String(req.body.fname).trim() : "";
    const lastName = req.body.lname ? String(req.body.lname).trim() : "";
    const email = req.body.email ? String(req.body.email).trim() : "";
    const phone = req.body.phone ? String(req.body.phone).trim() : "";
    const message = req.body.message ? String(req.body.message).trim() : "";

    if (!message) {
      return res.redirect("/#contact");
    }

    await store.createContactMessage({
      firstName,
      lastName,
      email,
      phone,
      message,
    });
    return res.redirect("/?contact=sent#contact");
  })
);

router.get("/login", (req, res) => {
  const next = sanitizeRedirectTarget(req.query.next, "");
  res.render("login", {
    pageTitle: "Sign In",
    activeNav: "login",
    next,
    loginNotice: Boolean(next),
  });
});

router.get("/register", (req, res) => {
  const next = sanitizeRedirectTarget(req.query.next, "");
  res.render("register", {
    pageTitle: "Create Account",
    activeNav: "register",
    domains: LEARNING_DOMAINS,
    abroadCountries: ABROAD_COUNTRIES,
    next,
    loginNotice: Boolean(next),
  });
});

router.get("/logout", (req, res) => {
  clearAuthCookie(res);
  res.redirect("/");
});

router.post("/logout", (req, res) => {
  clearAuthCookie(res);
  res.redirect("/");
});

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const username = req.body.username ? String(req.body.username).trim() : "";
    const email = req.body.email
      ? String(req.body.email).trim().toLowerCase()
      : "";
    const password = req.body.password ? String(req.body.password) : "";
    const role = req.body.role ? String(req.body.role).trim() : "student";
    const college = req.body.college ? String(req.body.college).trim() : "";
    const country = req.body.country ? String(req.body.country).trim() : "India";
    const state = req.body.state ? String(req.body.state).trim() : "";
    const city = req.body.city ? String(req.body.city).trim() : "";
    const gradYear = req.body.grad_year ? String(req.body.grad_year).trim() : "";
    const skills = req.body.skills ? String(req.body.skills).trim() : "";
    const linkedinUrl = req.body.linkedin_url
      ? String(req.body.linkedin_url).trim()
      : "";
    const targetDomain = req.body.target_domain
      ? String(req.body.target_domain).trim()
      : "";
    const profileVisibility =
      req.body.profile_visibility === "private" ? "private" : "public";
    const studyAbroadCountry = req.body.study_abroad_country
      ? String(req.body.study_abroad_country).trim()
      : "";
    const nextUrl = sanitizeRedirectTarget(req.body.next, "");

    if (!username || !email || !password) {
      return res.render("register", {
        pageTitle: "Create Account",
        domains: LEARNING_DOMAINS,
        error: "Username, email, and password are required",
        next: nextUrl,
      });
    }

    if (password.length < 6) {
      return res.render("register", {
        pageTitle: "Create Account",
        domains: LEARNING_DOMAINS,
        error: "Minimum length of the password must be 6",
        next: nextUrl,
      });
    }

    const [emailExist, usernameExists] = await Promise.all([
      store.findUserByEmail(email),
      store.findUserByUsername(username),
    ]);

    if (emailExist) {
      return res.render("register", {
        pageTitle: "Create Account",
        domains: LEARNING_DOMAINS,
        error: "Email already exists",
        next: nextUrl,
      });
    }
    if (usernameExists) {
      return res.render("register", {
        pageTitle: "Create Account",
        domains: LEARNING_DOMAINS,
        error: "This username is already taken",
        next: nextUrl,
      });
    }

    const salt = await bcrypt.genSalt(7);
    const hashPassword = await bcrypt.hash(password, salt);

    try {
      const savedUser = await store.createUser({
        username,
        email,
        passwordHash: hashPassword,
        role,
        college,
        country,
        state,
        city,
        gradYear,
        skills,
        linkedinUrl,
        targetDomain,
        profileVisibility,
        studyAbroadCountry,
      });
      const token = signUserToken(savedUser.id);
      setAuthCookie(res, token);
      res.header("auth-token", token);
      return res.redirect(nextUrl || "/dashboard");
    } catch (e) {
      if (e && (e.code === 11000 || e.code === "23505")) {
        return res.render("register", {
          pageTitle: "Create Account",
          domains: LEARNING_DOMAINS,
          error: "Email or username already exists",
          next: nextUrl,
        });
      }
      return res.status(400).send(e.message || "Registration failed");
    }
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const email = req.body.email
      ? String(req.body.email).trim().toLowerCase()
      : "";
    const password = req.body.password ? String(req.body.password) : "";
    const nextUrl = sanitizeRedirectTarget(req.body.next, "");

    if (!email || !password) {
      return res.render("login", {
        pageTitle: "Sign In",
        error: "Email and password are required",
        next: nextUrl,
      });
    }

    const user = await store.findUserByEmail(email);
    if (!user) {
      return res.render("login", {
        pageTitle: "Sign In",
        error: "No such email exists",
        next: nextUrl,
      });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.render("login", {
        pageTitle: "Sign In",
        error: "Invalid password",
        next: nextUrl,
      });
    }

    const token = signUserToken(user.id);
    setAuthCookie(res, token);
    res.header("auth-token", token);
    return res.redirect(nextUrl || "/dashboard");
  })
);

// Free-explore Q&A read routes; interactive Q&A writes require login
router.get("/cards/:userId", (req, res) => {
  const userId = req.user?.id || req.params.userId || "";
  res.render("cards", {
    pageTitle: "Q&A Categories",
    activeNav: "qna",
    categories: QNA_CATEGORIES,
    userId,
  });
});

router.get("/cards", (req, res) => {
  res.render("cards", {
    pageTitle: "Q&A Categories",
    activeNav: "qna",
    categories: QNA_CATEGORIES,
    userId: req.user?.id || "",
  });
});

router.get(
  "/questions",
  asyncHandler(async (req, res) => {
    await renderQuestionsPage(req, res, { paramUserId: "" });
  })
);

router.get(
  "/questions/:userid",
  asyncHandler(async (req, res) => {
    await renderQuestionsPage(req, res, { paramUserId: req.params.userid });
  })
);

router.get(
  "/answers",
  asyncHandler(async (req, res) => {
    await renderAnswersPage(req, res, { paramUserId: "" });
  })
);

router.get(
  "/answers/:id",
  asyncHandler(async (req, res) => {
    await renderAnswersPage(req, res, { paramUserId: req.params.id });
  })
);

router.get(
  "/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.render("profile", {
      pageTitle: "My Profile",
      activeNav: "profile",
      profile: req.user,
      domains: LEARNING_DOMAINS,
      abroadCountries: ABROAD_COUNTRIES,
      isOwnProfile: true,
      saved: req.query.saved === "1",
    });
  })
);

router.post(
  "/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const role = req.body.role ? String(req.body.role).trim() : "student";
    const college = req.body.college ? String(req.body.college).trim() : "";
    const country = req.body.country ? String(req.body.country).trim() : "";
    const state = req.body.state ? String(req.body.state).trim() : "";
    const city = req.body.city ? String(req.body.city).trim() : "";
    const gradYear = req.body.grad_year ? String(req.body.grad_year).trim() : "";
    const skills = req.body.skills ? String(req.body.skills).trim() : "";
    const bio = req.body.bio ? String(req.body.bio).trim() : "";
    const githubUrl = req.body.github_url
      ? String(req.body.github_url).trim()
      : "";
    const linkedinUrl = req.body.linkedin_url
      ? String(req.body.linkedin_url).trim()
      : "";
    const targetDomain = req.body.target_domain
      ? String(req.body.target_domain).trim()
      : "";
    const profileVisibility =
      req.body.profile_visibility === "private" ? "private" : "public";
    const studyAbroadCountry = req.body.study_abroad_country
      ? String(req.body.study_abroad_country).trim()
      : "";

    await store.updateUserProfile(req.user.id, {
      role,
      college,
      country,
      state,
      city,
      gradYear,
      skills,
      bio,
      githubUrl,
      linkedinUrl,
      targetDomain,
      profileVisibility,
      studyAbroadCountry,
    });
    if (req.body.focus_track) {
      const requestedFocus = String(req.body.focus_track).trim();
      const validFocus = FOCUS_TRACKS.some((f) => f.key === requestedFocus)
        ? requestedFocus
        : "all";
      setFocusCookie(res, validFocus);
      try {
        await store.updateUserFocusTrack(req.user.id, validFocus);
      } catch (err) {
        // Ignore if store backend lacks optional focus persistence
      }
    }
    return res.redirect("/profile?saved=1");
  })
);

router.get(
  "/profile/:id",
  asyncHandler(async (req, res) => {
    if (!isValidId(req.params.id)) {
      return res.status(404).send("Profile not found");
    }
    const profile = await store.findUserById(req.params.id);
    if (!profile) {
      return res.status(404).send("Profile not found");
    }
    const isOwnProfile = Boolean(req.user && req.user.id === profile.id);
    const isMentor = Boolean(req.user && isMentorOrGuideRole(req.user.role));
    if (profile.profile_visibility === "private" && !isOwnProfile && !isMentor) {
      return res
        .status(403)
        .send("This member has set their profile visibility to Private.");
    }
    res.render("profile", {
      pageTitle: `${profile.username} — Profile`,
      activeNav: "profile",
      profile,
      domains: LEARNING_DOMAINS,
      abroadCountries: ABROAD_COUNTRIES,
      isOwnProfile,
    });
  })
);

router.post("/cards", (req, res) => {
  const category = req.body.category ? String(req.body.category).trim() : "";
  const refererUrl = parseReferer(req);
  const userId =
    (req.user && req.user.id) ||
    (req.body.userId && String(req.body.userId).trim()) ||
    (refererUrl ? extractUserIdFromPath(refererUrl.pathname, "/cards") : "");

  if (!category) {
    return res.redirect(
      userId ? `/cards/${encodeURIComponent(userId)}` : "/cards"
    );
  }

  const basePath = userId
    ? `/questions/${encodeURIComponent(userId)}`
    : "/questions";
  return res.redirect(`${basePath}?cat=${encodeURIComponent(category)}`);
});

router.post(
  "/questions",
  asyncHandler(async (req, res) => {
    const refererUrl = parseReferer(req);
    const userId =
      (req.user && req.user.id) ||
      (req.body.userId && String(req.body.userId).trim()) ||
      (refererUrl
        ? extractUserIdFromPath(refererUrl.pathname, "/questions")
        : "");
    const category = decodeCategory(
      req.body.category || (refererUrl && refererUrl.searchParams.get("cat"))
    );
    const questionText = req.body.question
      ? String(req.body.question).trim()
      : "";

    if (!isValidId(userId)) {
      return res.redirect(
        `/login?next=${encodeURIComponent(
          `/questions?cat=${encodeURIComponent(category || "Others")}`
        )}`
      );
    }

    const owner = await store.findUserById(userId);
    if (!owner) {
      return res.redirect("/login");
    }

    if (!questionText) {
      return res.redirect(
        `/questions/${encodeURIComponent(userId)}?cat=${encodeURIComponent(
          category || "Others"
        )}`
      );
    }

    const visibility = req.body.visibility === "private" ? "private" : "public";
    await store.createQuestion({
      question: questionText,
      category: category || "Others",
      ownerId: userId,
      visibility,
    });

    return res.redirect(
      `/questions/${encodeURIComponent(userId)}?cat=${encodeURIComponent(
        category || "Others"
      )}`
    );
  })
);

router.post(
  "/answers",
  asyncHandler(async (req, res) => {
    const qId = req.body.q_id ? String(req.body.q_id).trim() : "";
    if (!isValidId(qId)) {
      return res.status(400).send("Invalid question ID");
    }

    const question = await store.findQuestionById(qId);
    if (!question) {
      return res.status(404).send("Question not found");
    }

    const refererUrl = parseReferer(req);
    const userId =
      (req.user && req.user.id) ||
      (req.body.userId && String(req.body.userId).trim()) ||
      (refererUrl
        ? extractUserIdFromPath(refererUrl.pathname, "/questions")
        : "");
    const category = decodeCategory(
      req.body.category ||
        (refererUrl && refererUrl.searchParams.get("cat")) ||
        question.category
    );

    const params = new URLSearchParams();
    if (category) params.set("cat", category);
    params.set("q_id", qId);

    const basePath = userId
      ? `/answers/${encodeURIComponent(userId)}`
      : "/answers";
    return res.redirect(`${basePath}?${params.toString()}`);
  })
);

router.post(
  "/answer_qn",
  asyncHandler(async (req, res) => {
    const refererUrl = parseReferer(req);
    const qId =
      (req.body.q_id && String(req.body.q_id).trim()) ||
      (refererUrl ? refererUrl.searchParams.get("q_id") || "" : "");
    const userId =
      (req.user && req.user.id) ||
      (req.body.userId && String(req.body.userId).trim()) ||
      (refererUrl ? extractUserIdFromPath(refererUrl.pathname, "/answers") : "");
    const category = decodeCategory(
      req.body.category || (refererUrl && refererUrl.searchParams.get("cat"))
    );
    const answerText = req.body.answer ? String(req.body.answer).trim() : "";

    if (!isValidId(userId)) {
      return res.redirect("/login");
    }
    if (!isValidId(qId)) {
      return res.status(400).send("Invalid question ID");
    }

    const [author, question] = await Promise.all([
      store.findUserById(userId),
      store.findQuestionById(qId),
    ]);
    if (!author) {
      return res.redirect("/login");
    }
    if (!question) {
      return res.status(404).send("Question not found");
    }

    const params = new URLSearchParams();
    if (category) params.set("cat", category);
    params.set("q_id", qId);
    const redirectTarget = `/answers/${encodeURIComponent(
      userId
    )}?${params.toString()}`;

    if (!answerText) {
      return res.redirect(redirectTarget);
    }

    await store.createAnswer({
      questionId: qId,
      answerTxt: answerText,
      authorId: userId,
    });

    return res.redirect(redirectTarget);
  })
);

router.post(
  "/answers/:answerId/comments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const answerId = req.params.answerId;
    const body = req.body.comment ? String(req.body.comment).trim() : "";
    const qId = req.body.q_id ? String(req.body.q_id).trim() : "";
    const category = req.body.category ? String(req.body.category).trim() : "";

    if (body && isValidId(answerId)) {
      const answer = await store.findAnswerById(answerId);
      if (answer) {
        await store.createComment({
          targetType: "answer",
          targetId: answerId,
          authorId: req.user.id,
          authorName: req.user.username,
          body,
        });
      }
    }

    const params = new URLSearchParams();
    if (category) params.set("cat", category);
    if (qId) params.set("q_id", qId);
    return res.redirect(
      `/answers/${encodeURIComponent(req.user.id)}?${params.toString()}`
    );
  })
);

module.exports = router;
