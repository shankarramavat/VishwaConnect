const express = require("express");
const router = new express.Router();
const store = require("../db/store");
const { PLACEMENT_TRACKS, RESUME_CHECKLIST } = require("../db/seedData");
const { requireAuth } = require("../middleware/auth");

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// 1. Placement Series, Roadmaps & Interview Vault
router.get(
  "/placement",
  asyncHandler(async (req, res) => {
    const search = req.query.q ? String(req.query.q).trim() : "";
    const [completedSteps, experiences] = await Promise.all([
      req.user ? store.getRoadmapProgress(req.user.id) : [],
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

// 2. Hackathons & Partner Finder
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

// 3. Startup Openings & Project Co-Builder Board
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

// 4. Research Guidance & Mentors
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
  requireAuth,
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
  requireAuth,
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

// 5. Learning Blogs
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

// 6. Personal Activity & Bookmarks Dashboard
router.get(
  "/dashboard",
  requireAuth,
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

// 7. Interactive JSON Actions (Upvotes & Bookmarks)
router.post(
  "/api/upvotes",
  requireAuth,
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

module.exports = router;
