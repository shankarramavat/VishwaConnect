const { PLACEMENT_TRACKS, EXAM_TRACKS } = require("../db/seedData");

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((w) => w.length >= 2);
}

/**
 * Compute per-student learning statistics and personalized recommendations
 * across courses, district mentors, competitive exams, and campus events.
 */
function buildStudentRecommendations({
  user,
  dashboardData,
  allResources = [],
  allMentors = [],
  allEvents = [],
}) {
  const completedSteps = dashboardData?.completedSteps || [];
  const bookmarks = dashboardData?.bookmarks || [];
  const mentorRequests = dashboardData?.mentorRequests || [];
  const rsvpedEvents = dashboardData?.rsvpedEvents || [];
  const joinedCommunities = dashboardData?.joinedCommunities || [];
  const practiceProgress = dashboardData?.practiceProgress || [];
  const practiceSolvedCount = practiceProgress.filter((p) => p.status === "solved").length;
  const practiceAttemptedCount = practiceProgress.filter((p) => p.status === "attempted").length;

  const totalRoadmapSteps = PLACEMENT_TRACKS.reduce(
    (sum, t) => sum + t.steps.length,
    0
  );
  const completedTrackSteps = completedSteps.filter((id) =>
    PLACEMENT_TRACKS.some((t) => t.steps.some((s) => s.id === id))
  ).length;
  const roadmapPct = totalRoadmapSteps
    ? Math.round((completedTrackSteps / totalRoadmapSteps) * 100)
    : 0;

  const profileChecks = [
    Boolean(user?.target_domain),
    Boolean(user?.state),
    Boolean(user?.city),
    Boolean(user?.skills),
    Boolean(user?.linkedin_url),
  ];
  const profilePct = Math.round(
    (profileChecks.filter(Boolean).length / profileChecks.length) * 100
  );

  // Weighted 0-100 readiness & engagement index
  const activityScore = Math.min(
    40,
    completedTrackSteps * 4 +
      practiceSolvedCount * 5 +
      (user?.question_count || 0) * 5 +
      (user?.answer_count || 0) * 6 +
      mentorRequests.length * 10 +
      rsvpedEvents.length * 6 +
      joinedCommunities.length * 6
  );
  const readinessScore = Math.min(
    100,
    Math.round(profilePct * 0.35 + roadmapPct * 0.25 + activityScore)
  );

  const userKeywords = new Set([
    ...tokenize(user?.target_domain),
    ...tokenize(user?.skills),
    ...tokenize(user?.study_abroad_country),
    ...tokenize(user?.college),
  ]);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.item_id));
  const rsvpIds = new Set(rsvpedEvents.map((e) => e.id));

  // 1. Recommended Learning Resources (YouTube, Websites, Paid Courses)
  const scoredResources = allResources
    .filter((r) => !bookmarkedIds.has(r.id))
    .map((r) => {
      const hay = `${r.domain} ${r.domain_group} ${r.title} ${r.description}`.toLowerCase();
      let score = Number(r.upvotes || 0) * 0.1;
      if (user?.target_domain && r.domain === user.target_domain) score += 20;
      for (const kw of userKeywords) {
        if (hay.includes(kw)) score += 4;
      }
      if (!r.is_paid) score += 2;
      return { item: r, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.item);

  // 2. Recommended Local District & Domain Mentors
  const scoredMentors = allMentors
    .map((m) => {
      let score = m.first_session_free ? 4 : 0;
      if (user?.state && (m.state || "").toLowerCase() === user.state.toLowerCase()) {
        score += 10;
      }
      if (user?.city && (m.city || "").toLowerCase() === user.city.toLowerCase()) {
        score += 15;
      }
      const hay = `${m.domain} ${m.domain_group} ${m.topics} ${m.bio}`.toLowerCase();
      for (const kw of userKeywords) {
        if (hay.includes(kw)) score += 5;
      }
      return { item: m, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.item);

  // 3. Recommended Competitive Exams
  const scoredExams = EXAM_TRACKS.map((ex) => {
    let score = 0;
    const hay = `${ex.name} ${ex.category} ${ex.audience} ${ex.syllabus_focus}`.toLowerCase();
    for (const kw of userKeywords) {
      if (hay.includes(kw)) score += 6;
    }
    if (user?.study_abroad_country && /(gmat|gre|usmle|phd)/i.test(ex.id)) {
      score += 12;
    }
    if (user?.target_domain && /finance|ca|cfa|mba/i.test(user.target_domain) && /ca|cs|cfa|cat|gmat/i.test(ex.id)) {
      score += 12;
    }
    if (user?.target_domain && /medical|psychology/i.test(user.target_domain) && /neet|usmle|psych/i.test(ex.id)) {
      score += 14;
    }
    if (user?.target_domain && /law|civil/i.test(user.target_domain) && /law|upsc|state_psc/i.test(ex.id)) {
      score += 14;
    }
    return { item: ex, score };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.item);

  // 4. Recommended Events
  const scoredEvents = allEvents
    .filter((e) => !rsvpIds.has(e.id))
    .map((e) => {
      let score = e.mode === "Online" ? 3 : 0;
      if (user?.city && (e.city || "").toLowerCase() === user.city.toLowerCase()) {
        score += 12;
      }
      const hay = `${e.title} ${e.category} ${e.description}`.toLowerCase();
      for (const kw of userKeywords) {
        if (hay.includes(kw)) score += 4;
      }
      return { item: e, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.item);

  // 5. Actionable Next-Step Suggestions
  const nextSteps = [];
  if (!user?.city || !user?.state || !user?.target_domain) {
    nextSteps.push({
      badge: "Profile Setup",
      title: "Add your State, City/District & Domain for laser-accurate matching",
      actionText: "Complete Profile",
      url: "/profile",
    });
  }
  if (completedTrackSteps < 3) {
    nextSteps.push({
      badge: "Learning Momentum",
      title: `Check off your next Zero-to-Hero milestones (${completedTrackSteps}/${totalRoadmapSteps} done)`,
      actionText: "Open Roadmaps",
      url: "/placement",
    });
  }
  if (mentorRequests.length === 0) {
    const locationQuery = user?.state
      ? `?state=${encodeURIComponent(user.state)}${user?.city ? `&city=${encodeURIComponent(user.city)}` : ""}`
      : "";
    nextSteps.push({
      badge: "1st Session FREE",
      title: user?.city
        ? `Book your FREE 1st session with a Mentor in ${user.city}`
        : "Book your FREE 1st mentorship session across Tech, Design, Finance or Exams",
      actionText: "Browse Mentors",
      url: `/mentors${locationQuery}`,
    });
  }
  if (joinedCommunities.length === 0) {
    nextSteps.push({
      badge: "Peer Circle",
      title: "Join your Department or Exam Community to find study partners & notes",
      actionText: "Explore Chapters",
      url: "/communities",
    });
  }
  if (practiceSolvedCount < 3) {
    nextSteps.push({
      badge: "Practice & Analysis",
      title: `Solve at least 3 free practice sets in your stream (${practiceSolvedCount} solved so far)`,
      actionText: "Open Practice Arena",
      url: "/practice",
    });
  }
  if (user?.study_abroad_country) {
    nextSteps.push({
      badge: `Study Abroad · ${user.study_abroad_country}`,
      title: `Review ${user.study_abroad_country} scholarships, visa steps & connect with seniors abroad`,
      actionText: "Open Abroad Hub",
      url: `/abroad?country=${encodeURIComponent(user.study_abroad_country)}`,
    });
  }

  return {
    stats: {
      xp: Number(user?.xp || 0),
      readinessScore,
      profilePct,
      roadmapPct,
      completedTrackSteps,
      totalRoadmapSteps,
      bookmarksCount: bookmarks.length,
      mentorSessionsCount: mentorRequests.length,
      eventsJoinedCount: rsvpedEvents.length,
      communitiesCount: joinedCommunities.length,
      practiceSolvedCount,
      practiceAttemptedCount,
    },
    recommendedResources: scoredResources,
    recommendedMentors: scoredMentors,
    recommendedExams: scoredExams,
    recommendedEvents: scoredEvents,
    nextSteps: nextSteps.slice(0, 4),
  };
}

module.exports = {
  buildStudentRecommendations,
};
