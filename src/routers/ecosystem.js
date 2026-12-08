const express = require("express");
const router = new express.Router();
const store = require("../db/store");
const {
  PLACEMENT_TRACKS,
  RESUME_CHECKLIST,
  LEARNING_DOMAINS,
} = require("../db/seedData");
const { requireAuth } = require("../middleware/auth");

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

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// All ecosystem exploration routes require login
router.use(requireAuth);

// 1. Placement Series, Roadmaps & Interview Vault
router.get(
  "/placement",
  asyncHandler(async (req, res) => {
    const search = req.query.q ? String(req.query.q).trim() : "";
    const [completedSteps, experiences] = await Promise.all([
      store.getRoadmapProgress(req.user.id),
      store.listInterviewExperiences({ search }),
    ]);

    const completedSet = new Set(completedSteps);
    const tracks = PLACEMENT_TRACKS.map((track) => {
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
      pageTitle: "Placement Series & Zero-to-Hero Roadmaps",
      activeNav: "placement",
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
  asyncHandler(async (req, res) => {
    const stepId = req.body.stepId ? String(req.body.stepId).trim() : "";
    if (!stepId) {
      return res.status(400).json({ ok: false, error: "stepId is required" });
    }
    const result = await store.toggleRoadmapStep(req.user.id, stepId);
    return res.json({ ok: true, stepId, ...result });
  })
);

// 2. Domain Resources (YouTube Videos, Free Websites, Paid Courses)
router.get(
  "/resources",
  asyncHandler(async (req, res) => {
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const resourceType = req.query.type ? String(req.query.type).trim() : "";
    const pricing = req.query.pricing ? String(req.query.pricing).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const resources = await store.listDomainResources({
      domain,
      resourceType,
      pricing,
      search,
    });

    res.render("resources", {
      pageTitle: "Domain Learning Hub — YouTube, Free & Paid Resources",
      activeNav: "resources",
      domains: LEARNING_DOMAINS,
      resources,
      domain,
      resourceType,
      pricing,
      search,
      posted: req.query.posted === "1",
    });
  })
);

router.post(
  "/resources",
  asyncHandler(async (req, res) => {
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
    const description = req.body.description
      ? String(req.body.description).trim()
      : "";

    if (!title || !url) {
      return res.redirect("/resources");
    }

    await store.createDomainResource({
      domain,
      resourceType,
      isPaid,
      priceLabel,
      title,
      provider,
      level,
      url,
      description,
      authorId: req.user.id,
    });
    return res.redirect(`/resources?domain=${encodeURIComponent(domain)}&posted=1`);
  })
);

// 3. Country-Wise Government & Public Sector Jobs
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

// 4. Global Peers Directory (LinkedIn Connect + Private Chat)
router.get(
  "/people",
  asyncHandler(async (req, res) => {
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const country = req.query.country ? String(req.query.country).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";

    const peers = await store.listPeers({
      domain,
      country,
      search,
      excludeUserId: req.user.id,
    });

    res.render("people", {
      pageTitle: "Global Peers — LinkedIn Connect & Private Chat",
      activeNav: "people",
      domains: LEARNING_DOMAINS,
      peers,
      domain,
      country,
      search,
    });
  })
);

// 5. Private 1-on-1 Student Chat
router.get(
  "/chat",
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
  asyncHandler(async (req, res) => {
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

// 6. Hackathons & Partner Finder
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
  asyncHandler(async (req, res) => {
    const teamId = req.params.teamId;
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

// 7. Startup Openings & Project Co-Builder Board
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
  asyncHandler(async (req, res) => {
    const startupId = req.params.startupId;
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

// 8. Research Guidance & Mentors
router.get(
  "/mentors",
  asyncHandler(async (req, res) => {
    const domain = req.query.domain ? String(req.query.domain).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const mentors = await store.listMentors({ domain, search });

    res.render("mentors", {
      pageTitle: "Research Guidance & Mentors",
      activeNav: "mentors",
      mentors,
      domain,
      search,
      registered: req.query.registered === "1",
      requested: req.query.requested === "1",
    });
  })
);

router.post(
  "/mentors",
  asyncHandler(async (req, res) => {
    const name = req.body.name ? String(req.body.name).trim() : req.user.username;
    const headline = req.body.headline ? String(req.body.headline).trim() : "";
    const domain = req.body.domain
      ? String(req.body.domain).trim()
      : "Research & AI/ML";
    const affiliation = req.body.affiliation
      ? String(req.body.affiliation).trim()
      : req.user.college || "";
    const availability = req.body.availability
      ? String(req.body.availability).trim()
      : "";
    const topics = req.body.topics ? String(req.body.topics).trim() : "";
    const bio = req.body.bio ? String(req.body.bio).trim() : "";

    if (!headline || !topics) {
      return res.redirect("/mentors");
    }

    await store.createMentor({
      userId: req.user.id,
      name,
      headline,
      domain,
      affiliation,
      availability,
      topics,
      bio,
    });
    return res.redirect("/mentors?registered=1");
  })
);

router.post(
  "/mentors/:mentorId/request",
  asyncHandler(async (req, res) => {
    const mentorId = req.params.mentorId;
    const topic = req.body.topic ? String(req.body.topic).trim() : "";
    const message = req.body.message ? String(req.body.message).trim() : "";

    if (!topic) {
      return res.redirect("/mentors");
    }

    await store.createMentorshipRequest({
      mentorId,
      studentId: req.user.id,
      studentName: req.user.username,
      topic,
      message,
    });
    return res.redirect("/mentors?requested=1");
  })
);

// 9. Learning Blogs
router.get(
  "/blogs",
  asyncHandler(async (req, res) => {
    const category = req.query.cat ? String(req.query.cat).trim() : "";
    const search = req.query.q ? String(req.query.q).trim() : "";
    const blogs = await store.listBlogs({ category, search });

    res.render("blogs", {
      pageTitle: "Zero-to-Hero Learning Blogs",
      activeNav: "blogs",
      blogs,
      category,
      search,
    });
  })
);

router.post(
  "/blogs",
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
  asyncHandler(async (req, res) => {
    const blogId = req.params.id;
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

// 10. Personal Activity & Bookmarks Dashboard
router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const data = await store.getUserDashboardData(req.user.id);
    const totalRoadmapSteps = PLACEMENT_TRACKS.reduce(
      (sum, t) => sum + t.steps.length,
      0
    );
    const completedTrackSteps = data.completedSteps.filter((id) =>
      PLACEMENT_TRACKS.some((t) => t.steps.some((s) => s.id === id))
    ).length;
    const overallProgress = totalRoadmapSteps
      ? Math.round((completedTrackSteps / totalRoadmapSteps) * 100)
      : 0;

    res.render("dashboard", {
      pageTitle: "My Zero-to-Hero Dashboard",
      activeNav: "dashboard",
      ...data,
      overallProgress,
      completedTrackSteps,
      totalRoadmapSteps,
    });
  })
);

// 11. Interactive JSON Actions (Upvotes & Bookmarks)
router.post(
  "/api/upvotes",
  asyncHandler(async (req, res) => {
    const itemType = req.body.itemType ? String(req.body.itemType).trim() : "";
    const itemId = req.body.itemId ? String(req.body.itemId).trim() : "";
    if (!itemType || !itemId) {
      return res
        .status(400)
        .json({ ok: false, error: "itemType and itemId are required" });
    }
    const result = await store.toggleUpvote(req.user.id, itemType, itemId);
    return res.json({ ok: true, ...result });
  })
);

router.post(
  "/api/bookmarks",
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

module.exports = router;
