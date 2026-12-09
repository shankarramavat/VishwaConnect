const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const bcrypt = require("bcryptjs");
const jwt = require("../src/functions/jwt");

const app = require("../src/app");
const store = require("../src/db/store");
const verifyToken = require("../src/functions/verifyToken");
const { sortByQuestions, sortByAnswers } = require("../src/functions/sortMethods");
const { signUserToken } = require("../src/middleware/auth");

function request(server, method, path, { body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const reqHeaders = { ...headers };
    if (body !== null && !reqHeaders["content-type"]) {
      reqHeaders["content-type"] = "application/x-www-form-urlencoded";
    }
    if (body !== null) {
      reqHeaders["content-length"] = Buffer.byteLength(body);
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: address.port,
        path,
        method,
        agent: false,
        headers: reqHeaders,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data,
          });
        });
      }
    );

    req.on("error", reject);
    if (body !== null) {
      req.write(body);
    }
    req.end();
  });
}

function stubStore(t, overrides) {
  const originals = new Map();
  for (const [key, impl] of Object.entries(overrides)) {
    originals.set(key, store[key]);
    store[key] = impl;
  }
  t.after(() => {
    for (const [key, orig] of originals.entries()) {
      store[key] = orig;
    }
  });
}

async function startTestServer(t) {
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      })
  );
  return server;
}

test("Guests can explore the full platform freely while actions/chat/dashboard require login", async (t) => {
  const q1Id = "507f1f77bcf86cd799439101";

  stubStore(t, {
    checkHealth: async () => ({
      dbConfigured: true,
      dbBackend: "postgres",
      dbConnected: true,
    }),
    getEcosystemStats: async () => ({
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 5,
      blogs: 4,
      members: 10,
    }),
    listHackathons: async () => [],
    listHackathonTeams: async () => [],
    listStartups: async () => [],
    listProjects: async () => [],
    listMentors: async () => [
      {
        id: "mentor_01",
        name: "Dr. Kavita Iyer",
        mentor_role: "Research Guide & Teacher",
        headline: "ML Scientist",
        domain_group: "Technical",
        domain: "Research & AI/ML",
        state: "Maharashtra",
        city: "Pune",
        country: "India",
        affiliation: "Applied AI Lab",
        service_type: "Paid",
        price_label: "₹399 / session (1st Session FREE)",
        first_session_free: true,
        availability: "Sat 5 PM",
        topics: "Papers, SOP",
        linkedin_url: "https://linkedin.com",
        bio: "Mentors undergrads",
      },
    ],
    getStudentBookedMentorIds: async () => [],
    listDomainResources: async () => [
      {
        id: "res_fin",
        domain_group: "Financial & Business",
        domain: "Finance, Investing & FinTech",
        resource_type: "YouTube",
        is_paid: false,
        price_label: "Free",
        title: "Aswath Damodaran Valuation",
        provider: "YouTube",
        level: "Zero → Hero",
        url: "https://youtube.com",
        description: "Valuation lectures",
        upvotes: 38,
      },
    ],
    listGovJobs: async () => [],
    listPeers: async () => [],
    listBlogs: async () => [],
    findBlogById: async () => ({
      id: "blog_01",
      title: "Test Blog",
      category: "Finance & Business",
      read_time: "4 min",
      content: "Hello",
      author_name: "Arjun",
      upvotes: 1,
    }),
    listComments: async () => [],
    listInterviewExperiences: async () => [],
    findQuestionsByCategory: async () => [],
    listUsers: async () => [],
    findQuestionById: async () => ({
      id: q1Id,
      question: "Hostel WiFi?",
      category: "Hostel",
      author_name: "Community",
    }),
    findAnswersByQuestion: async () => [],
  });

  const server = await startTestServer(t);

  for (const exploreRoute of [
    "/",
    "/login",
    "/register",
    "/health",
    "/placement",
    "/resources",
    "/gov-jobs",
    "/people",
    "/hackathons",
    "/startups",
    "/mentors",
    "/blogs",
    "/blogs/blog_01",
    "/cards",
    "/questions?cat=Hostel",
    `/answers?q_id=${q1Id}`,
  ]) {
    const res = await request(server, "GET", exploreRoute);
    assert.equal(res.status, 200, `Expected free explore 200 on ${exploreRoute}`);
  }

  // Protected user workspaces & interactive actions require login
  for (const protectedRoute of ["/dashboard", "/profile", "/chat"]) {
    const res = await request(server, "GET", protectedRoute);
    assert.equal(res.status, 302);
    assert.match(res.headers.location, /^\/login\?next=/);
  }

  for (const protectedPost of ["/mentors/mentor_01/request", "/blogs", "/gov-jobs", "/resources"]) {
    const res = await request(server, "POST", protectedPost, { body: "title=Test" });
    assert.equal(res.status, 302);
    assert.match(res.headers.location, /^\/login\?next=/);
  }

  const unauthApi = await request(server, "POST", "/api/roadmaps/toggle", {
    body: JSON.stringify({ stepId: "dsa-1" }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(unauthApi.status, 401);
});

test("District filtering (Maharashtra -> Pune), mentor self-registration, first session free, and private chat", async (t) => {
  const user1Id = "507f1f77bcf86cd799439011";
  const user2Id = "507f1f77bcf86cd799439012";
  const passwordHash = await bcrypt.hash("secret123", 4);

  let registeredMentor = null;
  let bookedSession = null;
  let sentChat = null;
  let receivedPeerFilter = null;

  stubStore(t, {
    findUserById: async (id) => {
      if (id === user1Id) {
        return {
          id: user1Id,
          username: "aarav",
          email: "aarav@college.edu",
          password: passwordHash,
          role: "student",
          college: "VCACS",
          state: "Maharashtra",
          city: "Pune",
          country: "India",
          skills: "Python, UI/UX",
          xp: 50,
          question_count: 1,
          answer_count: 2,
        };
      }
      if (id === user2Id) {
        return {
          id: user2Id,
          username: "meera_pune",
          role: "student",
          state: "Maharashtra",
          city: "Pune",
          country: "India",
          linkedin_url: "https://linkedin.com/in/meera",
        };
      }
      return null;
    },
    listPeers: async (filters) => {
      receivedPeerFilter = filters;
      return [
        {
          id: user2Id,
          username: "meera_pune",
          role: "student",
          college: "COEP",
          state: "Maharashtra",
          city: "Pune",
          country: "India",
          skills: "Figma, React",
          target_domain: "UI/UX & Product Design",
          linkedin_url: "https://linkedin.com/in/meera",
          xp: 80,
        },
      ];
    },
    listMentors: async () => [
      {
        id: "mentor_04",
        name: "CA Aditya Kulkarni",
        mentor_role: "Teacher & Financial Mentor",
        headline: "CFA / CA Mentor",
        domain_group: "Financial & Business",
        domain: "Finance, Investing & FinTech",
        state: "Maharashtra",
        city: "Pune",
        country: "India",
        affiliation: "FinEdge Academy",
        service_type: "Paid",
        price_label: "₹499 / session (1st Session FREE)",
        first_session_free: true,
        availability: "Sat 7 PM",
        topics: "Valuation, RBI",
        linkedin_url: "https://linkedin.com",
        bio: "Finance mentor in Pune.",
      },
    ],
    getStudentBookedMentorIds: async () => [],
    createMentor: async (payload) => {
      registeredMentor = payload;
      return { id: "mentor_new", ...payload };
    },
    createMentorshipRequest: async (payload) => {
      bookedSession = payload;
      return {
        id: "req_1",
        ...payload,
        is_free_trial: true,
        session_fee_label: "First Session FREE (₹0 / $0)",
      };
    },
    listChatConversations: async () => [],
    getPrivateMessages: async () => [],
    sendPrivateMessage: async (payload) => {
      sentChat = payload;
      return { id: "pm_1", ...payload, created_at: new Date() };
    },
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(user1Id))}`;

  const punePeersRes = await request(
    server,
    "GET",
    "/people?state=Maharashtra&city=Pune",
    { headers: { cookie: cookieHeader } }
  );
  assert.equal(punePeersRes.status, 200);
  assert.equal(receivedPeerFilter.state, "Maharashtra");
  assert.equal(receivedPeerFilter.city, "Pune");
  assert.match(punePeersRes.body, /District Connect Active/);
  assert.match(punePeersRes.body, /meera_pune/);

  const mentorRegRes = await request(server, "POST", "/mentors", {
    body: "name=Prof+Shankar&mentor_role=Teacher+%2F+Educator&headline=Design+Lead&domain_group=Design+%26+Creative&domain=UI%2FUX+%26+Product+Design&state=Maharashtra&city=Pune&service_type=Paid&price_label=%E2%82%B9299&topics=Figma%2C+UX",
    headers: { cookie: cookieHeader },
  });
  assert.equal(mentorRegRes.status, 302);
  assert.equal(registeredMentor.state, "Maharashtra");
  assert.equal(registeredMentor.city, "Pune");
  assert.equal(registeredMentor.serviceType, "Paid");
  assert.equal(registeredMentor.domainGroup, "Design & Creative");

  const bookFreeTrial = await request(
    server,
    "POST",
    "/mentors/mentor_04/request",
    {
      body: "topic=DCF+Valuation&message=Need+guidance",
      headers: { cookie: cookieHeader },
    }
  );
  assert.equal(bookFreeTrial.status, 302);
  assert.equal(bookFreeTrial.headers.location, "/mentors?requested=1&trial=free");
  assert.equal(bookedSession.mentorId, "mentor_04");

  const chatRes = await request(
    server,
    "POST",
    `/api/chat/${user2Id}/messages`,
    {
      body: JSON.stringify({ message: "Hi Meera from Pune!" }),
      headers: {
        "content-type": "application/json",
        cookie: cookieHeader,
      },
    }
  );
  assert.equal(chatRes.status, 200);
  assert.equal(sentChat.body, "Hi Meera from Pune!");
});

test("sortMethods and verifyToken behave reliably", () => {
  const users = [
    { username: "alice", question_count: 10, answer_count: 1 },
    { username: "bob", question_count: 2, answer_count: 20 },
  ];
  assert.equal([...users].sort(sortByQuestions).reverse()[0].username, "alice");
  assert.equal([...users].sort(sortByAnswers).reverse()[0].username, "bob");

  const secret = process.env.JWT_SECRET || "Mylittlesecret";
  const token = jwt.sign({ _id: "507f1f77bcf86cd799439011" }, secret);
  let nextCalled = false;
  const reqValid = { header: () => token };
  verifyToken(reqValid, { status: () => ({ send: () => {} }) }, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("Study Abroad hub, Communities, Public/Private visibility & YouTube embeds work end-to-end", async (t) => {
  const studentAId = "64b1f1f1f1f1f1f1f1f1f201";
  const studentBId = "64b1f1f1f1f1f1f1f1f1f202";
  const mentorId = "64b1f1f1f1f1f1f1f1f1f203";

  let postedAbroadQuery = null;
  let joinedCommunity = null;
  let createdCommunityPost = null;

  stubStore(t, {
    findUserById: async (id) => {
      if (id === studentAId) {
        return {
          id: studentAId,
          username: "student_a",
          role: "student",
          profile_visibility: "private",
          xp: 30,
        };
      }
      if (id === studentBId) {
        return {
          id: studentBId,
          username: "student_b",
          role: "student",
          profile_visibility: "public",
          xp: 20,
        };
      }
      if (id === mentorId) {
        return {
          id: mentorId,
          username: "dr_mentor",
          role: "mentor",
          profile_visibility: "public",
          xp: 90,
        };
      }
      return null;
    },
    listPeers: async () => [
      {
        id: mentorId,
        username: "dr_mentor",
        role: "Alumni / Senior",
        college: "RWTH Aachen",
        country: "Germany",
        state: "NRW",
        city: "Aachen",
        study_abroad_country: "Germany",
        target_domain: "AI / ML & Data Science",
        linkedin_url: "https://linkedin.com/in/mentor",
        xp: 90,
      },
    ],
    listDomainResources: async () => [
      {
        id: "res_dsa_yt1",
        domain_group: "Technical",
        domain: "DSA & Coding Interviews",
        resource_type: "YouTube",
        is_paid: false,
        price_label: "Free",
        title: "Striver A2Z DSA",
        provider: "take U forward",
        level: "Zero → Hero",
        url: "https://www.youtube.com/watch?v=0bHoB32fuj0",
        video_id: "0bHoB32fuj0",
        description: "Complete DSA.",
        upvotes: 42,
      },
    ],
    getRoadmapProgress: async () => ["abroad_exam"],
    listAbroadQueries: async ({ viewer }) => {
      const items = [
        {
          id: "aq_pub",
          country: "Germany",
          topic: "APS",
          title: "Public APS query",
          body: "How long does APS take?",
          visibility: "public",
          isPrivate: false,
          owner_id: studentAId,
          author_name: "student_a",
          answers: [],
        },
        {
          id: "aq_priv",
          country: "United States",
          topic: "SOP",
          title: "Private GPA mitigation advice",
          body: "Confidential profile review",
          visibility: "private",
          isPrivate: true,
          owner_id: studentAId,
          author_name: "student_a",
          answers: [],
        },
      ];
      return items.filter(
        (q) =>
          q.visibility === "public" ||
          (viewer && (viewer.id === q.owner_id || viewer.role === "mentor"))
      );
    },
    findAbroadQueryById: async (id) =>
      id === "aq_priv"
        ? {
            id: "aq_priv",
            country: "United States",
            visibility: "private",
            owner_id: studentAId,
          }
        : null,
    createAbroadQuery: async (payload) => {
      postedAbroadQuery = payload;
      return { id: "aq_new", ...payload };
    },
    listCommunitiesSummary: async () => [
      {
        slug: "cse-it",
        name: "CSE & Information Technology",
        short_name: "CSE / IT",
        domain_group: "Technical",
        badge: "Software",
        tagline: "DSA & projects",
        memberCount: 5,
        postCount: 2,
        joined: true,
      },
    ],
    toggleCommunityMembership: async (payload) => {
      joinedCommunity = payload;
      return { joined: true };
    },
    listCommunityPosts: async () => [
      {
        id: "cp_1",
        community_slug: "cse-it",
        title: "Sunday Mock Circle",
        body: "Join at 10 AM IST.",
        post_type: "Study Circle",
        visibility: "public",
        author_name: "student_b",
      },
    ],
    createCommunityPost: async (payload) => {
      createdCommunityPost = payload;
      return { id: "cp_new", ...payload };
    },
    findQuestionById: async (id) =>
      id === "64b1f1f1f1f1f1f1f1f1f299"
        ? {
            id: "64b1f1f1f1f1f1f1f1f1f299",
            question: "Private career dilemma",
            category: "Placements",
            visibility: "private",
            owner_id: studentAId,
          }
        : null,
    findAnswersByQuestion: async () => [],
  });

  const server = await startTestServer(t);
  const cookieA = `vc_token=${encodeURIComponent(signUserToken(studentAId))}`;
  const cookieB = `vc_token=${encodeURIComponent(signUserToken(studentBId))}`;

  // 1. Playable YouTube embed preview renders on /resources
  const resPage = await request(server, "GET", "/resources");
  assert.equal(resPage.status, 200);
  assert.match(resPage.body, /data-video-embed="0bHoB32fuj0"/);

  // 2. Study Abroad visibility filtering: studentB does NOT see studentA's private query, studentA DOES
  const abroadB = await request(server, "GET", "/abroad", {
    headers: { cookie: cookieB },
  });
  assert.equal(abroadB.status, 200);
  assert.match(abroadB.body, /Public APS query/);
  assert.doesNotMatch(abroadB.body, /Private GPA mitigation advice/);

  const abroadA = await request(server, "GET", "/abroad", {
    headers: { cookie: cookieA },
  });
  assert.equal(abroadA.status, 200);
  assert.match(abroadA.body, /Private GPA mitigation advice/);

  // 3. StudentB cannot answer StudentA's private Abroad query
  const forbiddenAbroadReply = await request(
    server,
    "POST",
    "/abroad/queries/aq_priv/answer",
    {
      body: "body=Attempt+unauthorized+reply",
      headers: { cookie: cookieB },
    }
  );
  assert.equal(forbiddenAbroadReply.status, 403);

  // 4. Posting a private Study Abroad query works
  const askRes = await request(server, "POST", "/abroad/queries", {
    body: "country=Germany&topic=APS&title=My+Private+APS+Q&body=Details+here&visibility=private",
    headers: { cookie: cookieA },
  });
  assert.equal(askRes.status, 302);
  assert.equal(postedAbroadQuery.visibility, "private");
  assert.equal(postedAbroadQuery.country, "Germany");

  // 5. Communities directory, detail page, join & post work
  const commList = await request(server, "GET", "/communities");
  assert.equal(commList.status, 200);
  assert.match(commList.body, /CSE &amp; Information Technology|CSE & Information Technology/);

  const commDetail = await request(server, "GET", "/communities/cse-it", {
    headers: { cookie: cookieB },
  });
  assert.equal(commDetail.status, 200);
  assert.match(commDetail.body, /Sunday Mock Circle/);

  const joinRes = await request(server, "POST", "/communities/cse-it/join", {
    body: "",
    headers: { cookie: cookieB },
  });
  assert.equal(joinRes.status, 302);
  assert.equal(joinedCommunity.slug, "cse-it");

  const postCommRes = await request(server, "POST", "/communities/cse-it/posts", {
    body: "post_type=Study+Circle&visibility=members&title=Weekend+System+Design&body=Join+Sunday",
    headers: { cookie: cookieB },
  });
  assert.equal(postCommRes.status, 302);
  assert.equal(createdCommunityPost.visibility, "members");

  // 6. Private Q&A & Private profile access control
  const privAnsDenied = await request(
    server,
    "GET",
    "/answers?q_id=64b1f1f1f1f1f1f1f1f1f299",
    { headers: { cookie: cookieB } }
  );
  assert.equal(privAnsDenied.status, 403);

  const privAnsOwner = await request(
    server,
    "GET",
    "/answers?q_id=64b1f1f1f1f1f1f1f1f1f299",
    { headers: { cookie: cookieA } }
  );
  assert.equal(privAnsOwner.status, 200);

  const privProfileDenied = await request(
    server,
    "GET",
    `/profile/${studentAId}`,
    { headers: { cookie: cookieB } }
  );
  assert.equal(privProfileDenied.status, 403);

  const privProfileOwner = await request(
    server,
    "GET",
    `/profile/${studentAId}`,
    { headers: { cookie: cookieA } }
  );
  assert.equal(privProfileOwner.status, 200);
});

test("Landing quote, Exams Hub, Event Organizing, Wellness Chatbot & Student Analytics Recommendations work", async (t) => {
  const userId = "64b1f1f1f1f1f1f1f1f1f301";
  let createdEvent = null;
  let toggledRsvp = null;
  let savedExamTip = null;
  let savedCheckin = null;

  stubStore(t, {
    findUserById: async () => ({
      id: userId,
      username: "shankar_pune",
      role: "student",
      state: "Maharashtra",
      city: "Pune",
      country: "India",
      target_domain: "Finance, Investing & FinTech",
      skills: "CFA, Valuation, Excel",
      study_abroad_country: "United Kingdom",
      question_count: 2,
      answer_count: 3,
      xp: 120,
    }),
    getEcosystemStats: async () => ({
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 5,
      blogs: 3,
      members: 6,
      communities: 9,
    }),
    listHackathons: async () => [],
    listExamTips: async () => [
      {
        id: "tip_1",
        exam_id: "exam_cfa",
        author_name: "CA Aditya",
        resource_title: "ICAI & Valuation Notes",
        resource_type: "Free",
        url: "https://www.cfainstitute.org/",
        note: "Start with ethics and FSA early.",
      },
    ],
    createExamTip: async (payload) => {
      savedExamTip = payload;
      return { id: "tip_new", ...payload };
    },
    listDomainResources: async () => [
      {
        id: "res_fin_yt",
        domain_group: "Financial & Business",
        domain: "Finance, Investing & FinTech",
        resource_type: "YouTube",
        is_paid: false,
        price_label: "Free",
        title: "Valuation Lecture Series",
        provider: "NYU Stern",
        url: "https://www.youtube.com/watch?v=LYGYvN5LUbA",
        upvotes: 38,
      },
    ],
    listMentors: async () => [
      {
        id: "mentor_04",
        name: "CA Aditya Kulkarni",
        domain_group: "Financial & Business",
        domain: "Finance, Investing & FinTech",
        state: "Maharashtra",
        city: "Pune",
        first_session_free: true,
        topics: "DCF, CFA, Banking",
        bio: "Pune mentor.",
      },
    ],
    listEvents: async () => [
      {
        id: "evt_fin_case",
        title: "FinSeed Valuation & Corporate Governance Case Evening",
        category: "Case & Finance Summit",
        organizer_name: "CA Aditya Kulkarni",
        mode: "In-Person",
        state: "Maharashtra",
        city: "Pune",
        event_date: "Friday",
        time_slot: "5 PM IST",
        capacity: 80,
        rsvp_count: 29,
        description: "Hands-on balance sheet session.",
        isRsvped: false,
      },
    ],
    createEvent: async (payload) => {
      createdEvent = payload;
      return { id: "evt_new", ...payload };
    },
    toggleEventRsvp: async (payload) => {
      toggledRsvp = payload;
      return { rsvped: true };
    },
    listWellnessCheckins: async () => [
      { id: "wc_1", mood: "Calm & Focused", energy_level: 4, note: "Good study block" },
    ],
    createWellnessCheckin: async (payload) => {
      savedCheckin = payload;
      return { id: "wc_2", ...payload };
    },
    getUserDashboardData: async () => ({
      bookmarks: [],
      mentorRequests: [],
      teamRequests: [],
      applications: [],
      completedSteps: ["dsa-1", "dsa-2"],
      rsvpedEvents: [],
      organizedEvents: [],
      joinedCommunities: [],
      wellnessCheckins: [],
    }),
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(userId))}`;

  // 1. Landing hero displays inspiring Quote + About VishwaConnect explanation (not old copy)
  const homeRes = await request(server, "GET", "/");
  assert.equal(homeRes.status, 200);
  assert.match(homeRes.body, /Education is the passport to the future/);
  assert.match(homeRes.body, /About VishwaConnect:/);
  assert.doesNotMatch(homeRes.body, /Explore Freely\. Sign In to Learn, Connect &amp; Launch/);

  // 2. Competitive Exams Hub (GMAT, GRE, CAT, GATE, CA, CS, CFA, Law, UPSC, PhD, Psychology, Medical)
  const examsRes = await request(server, "GET", "/exams");
  assert.equal(examsRes.status, 200);
  assert.match(examsRes.body, /GMAT Focus Edition/);
  assert.match(examsRes.body, /GATE/);
  assert.match(examsRes.body, /USMLE/);
  assert.match(examsRes.body, /Psychology/);
  assert.match(examsRes.body, /Central Civil Services/);

  const tipRes = await request(server, "POST", "/exams/tips", {
    body: "exam_id=exam_gate&resource_type=Free&resource_title=GateOverflow+PYQs&url=https%3A%2F%2Fnptel.ac.in%2F&note=Great+CS+archive",
    headers: { cookie: cookieHeader },
  });
  assert.equal(tipRes.status, 302);
  assert.equal(savedExamTip.examId, "exam_gate");

  // 3. Events Hub organizing & RSVP
  const eventsRes = await request(server, "GET", "/events");
  assert.equal(eventsRes.status, 200);
  assert.match(eventsRes.body, /FinSeed Valuation/);

  const createEvtRes = await request(server, "POST", "/events", {
    body: "title=Pune+Medical+Research+Symposium&category=Medical+%26+Psychology+Circle&mode=In-Person&state=Maharashtra&city=Pune&event_date=25+Dec&time_slot=4+PM&capacity=60&description=Student+research+talks",
    headers: { cookie: cookieHeader },
  });
  assert.equal(createEvtRes.status, 302);
  assert.equal(createdEvent.city, "Pune");

  const rsvpRes = await request(server, "POST", "/events/evt_fin_case/rsvp", {
    body: "",
    headers: { cookie: cookieHeader },
  });
  assert.equal(rsvpRes.status, 302);
  assert.equal(toggledRsvp.eventId, "evt_fin_case");

  // 4. Mental Wellbeing Chatbot & Private Check-In
  const wellnessPage = await request(server, "GET", "/wellness", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(wellnessPage.status, 200);
  assert.match(wellnessPage.body, /4-4-4-4 Box Breathing Reset/);
  assert.match(wellnessPage.body, /Tele-MANAS/);

  const botExam = await request(server, "POST", "/api/wellness/chat", {
    body: JSON.stringify({ message: "I am panicked about GATE and GRE mock scores" }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(botExam.status, 200);
  const botExamJson = JSON.parse(botExam.body);
  assert.equal(botExamJson.ok, true);
  assert.equal(botExamJson.isCrisis, false);

  const botCrisis = await request(server, "POST", "/api/wellness/chat", {
    body: JSON.stringify({ message: "I feel hopeless and want to hurt myself" }),
    headers: { "content-type": "application/json" },
  });
  const botCrisisJson = JSON.parse(botCrisis.body);
  assert.equal(botCrisisJson.isCrisis, true);
  assert.match(botCrisisJson.reply, /14416/);

  const checkinRes = await request(server, "POST", "/wellness/checkin", {
    body: "mood=Balanced&energy_level=4&note=Better+after+walk",
    headers: { cookie: cookieHeader },
  });
  assert.equal(checkinRes.status, 302);
  assert.equal(savedCheckin.mood, "Balanced");

  // 5. Learning Analytics & Auto-Recommendations on /dashboard and /api/recommendations
  const dashRes = await request(server, "GET", "/dashboard", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(dashRes.status, 200);
  assert.match(dashRes.body, /Learning Analytics &amp; Smart Recommendations/);
  assert.match(dashRes.body, /CA Aditya Kulkarni/);

  const recApiRes = await request(server, "GET", "/api/recommendations", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(recApiRes.status, 200);
  const recJson = JSON.parse(recApiRes.body);
  assert.equal(recJson.ok, true);
  assert.ok(recJson.stats.readinessScore > 0);
  assert.equal(recJson.recommendedMentors[0].name, "CA Aditya Kulkarni");
});

test("Notifications Hub, Online Cross-Region Mentors fallback, Hero CTA, and Gemini Service work", async (t) => {
  const { extractCitations } = require("../src/functions/geminiService");
  const citations = extractCitations({
    steps: [
      {
        type: "model_output",
        content: [
          {
            type: "text",
            text: "Apply on NSP.",
            annotations: [
              { type: "url_citation", title: "National Scholarship Portal", url: "https://scholarships.gov.in/" },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(citations.length, 1);
  assert.equal(citations[0].url, "https://scholarships.gov.in/");

  const userId = "64b1f1f1f1f1f1f1f1f1f401";
  let postedNotif = null;
  let cachedWritten = null;

  stubStore(t, {
    findUserById: async () => ({
      id: userId,
      username: "priya_patna",
      role: "student",
      state: "Bihar",
      city: "Patna",
      country: "India",
      xp: 40,
    }),
    getEcosystemStats: async () => ({
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 8,
      blogs: 3,
      members: 6,
      communities: 9,
    }),
    listHackathons: async () => [],
    listNotifications: async () => [
      {
        id: "notif_nsp_all",
        category: "Scholarship",
        region: "All India (All States & UTs)",
        stream: "All Streams",
        title: "National Scholarship Portal (NSP)",
        deadline: "Annual Cycle",
        summary: "Central & State schemes across all states.",
        official_url: "https://scholarships.gov.in/",
        source_type: "Official Portal",
      },
    ],
    createNotification: async (payload) => {
      postedNotif = payload;
      return { id: "notif_new", ...payload };
    },
    listMentors: async ({ state }) => {
      if (state === "Bihar") return [];
      return [
        {
          id: "mentor_08",
          name: "Prof. Meenakshi Sundaram",
          mentor_role: "PhD & Scholarship Mentor",
          headline: "Online Pan-India Research Mentor",
          domain_group: "Technical",
          domain: "Research & PhD Scholars",
          state: "Online / Any Region",
          city: "Remote / Pan-India",
          availability: "Tue & Sat Online",
          bio: "Mentors across all Indian states.",
        },
      ];
    },
    getStudentBookedMentorIds: async () => [],
    getCachedAiResponse: async () => null,
    setCachedAiResponse: async (payload) => {
      cachedWritten = payload;
      return true;
    },
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(userId))}`;

  // 1. Hero CTA should say "Mentors (1st Free)" not "District Mentors (1st Free)", plus Alerts link
  const homeRes = await request(server, "GET", "/");
  assert.equal(homeRes.status, 200);
  assert.match(homeRes.body, /Mentors \(1st Free\)/);
  assert.doesNotMatch(homeRes.body, /District Mentors \(1st Free\)/);
  assert.match(homeRes.body, /Alerts, Scholarships &amp; Gemini AI/);

  // 2. Filtering an underrepresented state falls back cleanly to Online & Cross-Region Mentors
  const biharMentors = await request(server, "GET", "/mentors?state=Bihar&city=Patna");
  assert.equal(biharMentors.status, 200);
  assert.match(biharMentors.body, /Online &amp; Cross-Region Mentors Available Everywhere/);
  assert.match(biharMentors.body, /Prof\. Meenakshi Sundaram/);

  // 3. Notifications page & posting
  const notifPage = await request(server, "GET", "/notifications");
  assert.equal(notifPage.status, 200);
  assert.match(notifPage.body, /National Scholarship Portal/);
  assert.match(notifPage.body, /Gemini All-Region Study &amp; Resource Concierge/);

  const postNotif = await request(server, "POST", "/notifications", {
    body: "category=Scholarship&region=Bihar&stream=All&title=Bihar+Post+Matric+Scholarship&deadline=Dec+2026&official_url=https%3A%2F%2Fscholarships.gov.in%2F&summary=State+grant",
    headers: { cookie: cookieHeader },
  });
  assert.equal(postNotif.status, 302);
  assert.equal(postedNotif.region, "Bihar");

  // 4. Gemini regional advisor endpoint (returns curated fallback cleanly when GEMINI_API_KEY unset)
  const aiRes = await request(server, "POST", "/api/ai/study-guide", {
    body: JSON.stringify({
      region: "Bihar",
      stream: "Engineering & GATE Prep",
      language: "Hindi",
      query: "Best free GATE courses and scholarships?",
    }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(aiRes.status, 200);
  const aiJson = JSON.parse(aiRes.body);
  assert.equal(aiJson.ok, true);
  assert.match(aiJson.reply, /GATE|SWAYAM|National Scholarship Portal/);
  assert.ok(Array.isArray(aiJson.citations) && aiJson.citations.length > 0);
});

test("Practice Arena, Self-Tracking Plan Analyzer, Focus Mode filtering, and World Connect SVG work", async (t) => {
  const userId = "64b1f1f1f1f1f1f1f1f1f501";
  let updatedFocus = null;
  let trackedPayload = null;
  const savedProgress = [
    {
      problem_id: "prac_dsa_twosum",
      status: "solved",
      note: "Used hash map O(n)",
      updated_at: new Date().toISOString(),
    },
    {
      problem_id: "prac_fin_dcf",
      status: "attempted",
      note: "Check terminal growth rate",
      updated_at: new Date().toISOString(),
    },
  ];

  stubStore(t, {
    findUserById: async () => ({
      id: userId,
      username: "ananya_focus",
      role: "student",
      state: "Maharashtra",
      city: "Pune",
      country: "India",
      xp: 70,
      focus_track: updatedFocus || "all",
    }),
    getEcosystemStats: async () => ({
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 8,
      blogs: 4,
      members: 7,
      communities: 9,
    }),
    listHackathons: async () => [],
    listExamTips: async () => [],
    listDomainResources: async () => [],
    getRoadmapProgress: async () => [],
    getPracticeProgress: async () => savedProgress,
    updateUserFocusTrack: async (uid, focusTrack) => {
      updatedFocus = { uid, focusTrack };
      return focusTrack;
    },
    upsertPracticeProgress: async (payload) => {
      trackedPayload = payload;
      return {
        problem_id: payload.problemId,
        status: payload.status,
        note: payload.note,
        newlySolved: payload.status === "solved",
      };
    },
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(userId))}`;

  // 1. Home page includes World Connect animated SVG + Focus Bar + All modules by default
  const homeRes = await request(server, "GET", "/");
  assert.equal(homeRes.status, 200);
  assert.match(homeRes.body, /World Connect — Global Students Exploring Together/);
  assert.match(homeRes.body, /world-connect-svg/);
  assert.match(homeRes.body, /Free Practice Arena/);
  assert.match(homeRes.body, /Hackathon Radar &amp; Partner Finder/);

  // 2. Switching Focus Mode via POST /focus sets vc_focus cookie & stores track for signed-in user
  const focusPost = await request(server, "POST", "/focus", {
    body: "focus_track=medical-psych&next=%2Fexams",
    headers: { cookie: cookieHeader },
  });
  assert.equal(focusPost.status, 302);
  assert.equal(focusPost.headers.location, "/exams");
  assert.equal(updatedFocus.focusTrack, "medical-psych");
  const setCookies = Array.isArray(focusPost.headers["set-cookie"])
    ? focusPost.headers["set-cookie"].join("; ")
    : String(focusPost.headers["set-cookie"] || "");
  assert.match(setCookies, /vc_focus=medical-psych/);

  // 3. Anti-distraction Focus cookie hides unrelated cards on / and unrelated exams on /exams
  const focusedHome = await request(server, "GET", "/", {
    headers: { cookie: "vc_focus=medical-psych" },
  });
  assert.equal(focusedHome.status, 200);
  assert.match(focusedHome.body, /Focused Modules for Medical \(NEET\/USMLE\) &amp; Psychology/);
  assert.doesNotMatch(focusedHome.body, /Hackathon Radar &amp; Partner Finder/);

  const focusedExams = await request(server, "GET", "/exams", {
    headers: { cookie: "vc_focus=medical-psych" },
  });
  assert.equal(focusedExams.status, 200);
  assert.match(focusedExams.body, /USMLE \(Steps 1, 2 CK/);
  assert.match(focusedExams.body, /Psychology/);
  assert.doesNotMatch(focusedExams.body, /GATE \(Graduate Aptitude Test in Engineering\)/);

  // 4. Practice Arena renders Plan Analyzer, solved/attempted progress, and verified free platforms
  const practiceRes = await request(server, "GET", "/practice?track=all", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(practiceRes.status, 200);
  assert.match(practiceRes.body, /Practice Plan Analyzer/);
  assert.match(practiceRes.body, /CodeChef Practice/);
  assert.match(practiceRes.body, /PubMed/);
  assert.match(practiceRes.body, /Used hash map O\(n\)/);

  // 5. Practice tracking API requires auth when signed out and saves progress when signed in
  const unauthTrack = await request(server, "POST", "/api/practice/track", {
    body: JSON.stringify({ problemId: "prac_dsa_twosum", status: "solved" }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(unauthTrack.status, 401);

  const authTrack = await request(server, "POST", "/api/practice/track", {
    body: JSON.stringify({
      problemId: "prac_med_cardio",
      status: "solved",
      note: "Checked anterior wall STEMI criteria",
    }),
    headers: {
      "content-type": "application/json",
      cookie: cookieHeader,
    },
  });
  assert.equal(authTrack.status, 200);
  const trackJson = JSON.parse(authTrack.body);
  assert.equal(trackJson.ok, true);
  assert.equal(trackJson.newlySolved, true);
  assert.equal(trackedPayload.problemId, "prac_med_cardio");
});

test("Liquid Glass theme, Ambient World + Academic Icon backdrop, PrepKit Notebooks, Tools & Ctrl+K search work", async (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const css = fs.readFileSync(
    path.join(__dirname, "../public/css/ecosystem.css"),
    "utf8"
  );
  assert.match(css, /blur\(20px\)\s+saturate\(160%\)/);
  assert.match(css, /rgba\(255,\s*255,\s*255,\s*0\.1\)/);
  assert.match(css, /rgba\(255,\s*255,\s*255,\s*0\.25\)/);
  assert.match(css, /inset 0 1px 2px rgba\(255,\s*255,\s*255,\s*0\.4\)/);

  const userId = "64b1f1f1f1f1f1f1f1f1f601";
  stubStore(t, {
    findUserById: async () => ({
      id: userId,
      username: "prep_scholar",
      role: "student",
      xp: 85,
      focus_track: "all",
    }),
    getEcosystemStats: async () => ({
      questions: 5,
      hackathons: 3,
      startups: 3,
      mentors: 8,
      blogs: 4,
      members: 7,
      communities: 9,
    }),
    listHackathons: async () => [],
    getRoadmapProgress: async () => ["prep_dsa_1", "prep_dsa_2"],
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(userId))}`;

  // 1. Ambient world + Books/Laptop/Maths/Physics/Law/Medical SVG backdrop & Search modal present
  const homeRes = await request(server, "GET", "/");
  assert.equal(homeRes.status, 200);
  assert.match(homeRes.body, /vc-ambient-world-svg/);
  assert.match(homeRes.body, /Open Books Icon/);
  assert.match(homeRes.body, /Medical Clinical Cross/);
  assert.match(homeRes.body, /vc-cmd-modal/);

  // 2. PrepKit Hub & Focus filtering
  const prepHub = await request(server, "GET", "/prep", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(prepHub.status, 200);
  assert.match(prepHub.body, /5-Step Preparation Rhythm/);
  assert.match(prepHub.body, /Data Structures &amp; Algorithms/);
  assert.match(prepHub.body, /Medical \(NEET PG\/USMLE\) &amp; Clinical Psychology/);

  const prepMedicalFocus = await request(server, "GET", "/prep", {
    headers: { cookie: "vc_focus=medical-psych" },
  });
  assert.equal(prepMedicalFocus.status, 200);
  assert.match(prepMedicalFocus.body, /Medical \(NEET PG\/USMLE\) &amp; Clinical Psychology/);
  assert.doesNotMatch(prepMedicalFocus.body, /Data Structures &amp; Algorithms/);

  // 3. 3-Tab Subject Workspace (/prep/dsa) & 404 check
  const dsaRes = await request(server, "GET", "/prep/dsa", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(dsaRes.status, 200);
  assert.match(dsaRes.body, /Syllabus \(12\)/);
  assert.match(dsaRes.body, /Quick Notes \(3\)/);
  assert.match(dsaRes.body, /Resources \(3\)/);
  assert.match(dsaRes.body, /Dijkstra vs Bellman-Ford/);

  const badSubj = await request(server, "GET", "/prep/unknown-track");
  assert.equal(badSubj.status, 404);

  // 4. Prep Tools & Search Index API
  const toolsRes = await request(server, "GET", "/tools");
  assert.equal(toolsRes.status, 200);
  assert.match(toolsRes.body, /Weekly Study Schedule Generator/);
  assert.match(toolsRes.body, /Offer &amp; Fellowship Comparer/);
  assert.match(toolsRes.body, /India CTC/);

  const searchRes = await request(server, "GET", "/api/search-index");
  assert.equal(searchRes.status, 200);
  const searchJson = JSON.parse(searchRes.body);
  assert.equal(searchJson.ok, true);
  assert.ok(searchJson.items.length >= 25);
});

test("BM25 AI/ML RAG Tutor, Multi-Turn Chat API, Focus Hub Jumps & Resource Domain Matching work cleanly", async (t) => {
  const { answerStudentQuery } = require("../src/functions/aiEngine");

  // 1. Verify zero cross-domain pollution in BM25 RAG (DSA stays in Tech, Medical stays in Medical)
  const dsaAns = answerStudentQuery({ query: "Best free DSA study material and Dijkstra algorithms" });
  assert.equal(dsaAns.detectedTrack, "tech");
  assert.match(dsaAns.reply, /Dijkstra|DSA|Algorithms|CodeChef|CSES/i);
  assert.doesNotMatch(dsaAns.reply, /ICAI BOS Knowledge Portal/);

  const medAns = answerStudentQuery({ query: "Explain acute pericarditis ECG vs STEMI for USMLE" });
  assert.equal(medAns.detectedTrack, "medical-psych");
  assert.match(medAns.reply, /pericarditis|Winter|ECG|Clinical/i);

  stubStore(t, {
    listDomainResources: async ({ domainGroup }) => {
      const { STARTER_DOMAIN_RESOURCES } = require("../src/db/seedData");
      if (!domainGroup) return STARTER_DOMAIN_RESOURCES;
      return STARTER_DOMAIN_RESOURCES.filter((r) => r.domain_group === domainGroup);
    },
    getCachedAiResponse: async () => null,
    setCachedAiResponse: async () => true,
  });

  const server = await startTestServer(t);

  // 2. Focus bar renders Direct Domain Jump Links when Focus Mode is active
  const focusedRes = await request(server, "GET", "/?contact=0", {
    headers: { cookie: "vc_focus=medical-psych" },
  });
  assert.equal(focusedRes.status, 200);
  assert.match(focusedRes.body, /href="\/prep\/medical-psych"/);
  assert.match(focusedRes.body, /href="\/resources\?track=medical-psych"/);

  // 3. Resources Hub exposes category pills, matching Study Notebooks, and UI/UX Design items
  const designResources = await request(server, "GET", "/resources?group=Design+%26+Creative");
  assert.equal(designResources.status, 200);
  assert.match(designResources.body, /Matched Structured Study Notebooks/);
  assert.match(designResources.body, /Laws of UX/);

  // 4. Dedicated /ai-tutor page, floating AI widget on site pages, and POST /api/ai/chat multi-turn endpoint
  const tutorPage = await request(server, "GET", "/ai-tutor");
  assert.equal(tutorPage.status, 200);
  assert.match(tutorPage.body, /Interactive AI Study Tutor/);
  assert.doesNotMatch(tutorPage.body, /id="vc-ai-widget"/);
  assert.match(designResources.body, /id="vc-ai-widget"/);

  const badChat = await request(server, "POST", "/api/ai/chat", {
    body: JSON.stringify({ query: "   " }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(badChat.status, 400);

  const chatRes = await request(server, "POST", "/api/ai/chat", {
    body: JSON.stringify({
      query: "Walk through $100 depreciation across 3 statements for CA/CFA",
      history: [{ role: "user", content: "I am preparing for Finance interviews" }],
    }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(chatRes.status, 200);
  const chatJson = JSON.parse(chatRes.body);
  assert.equal(chatJson.ok, true);
  assert.equal(chatJson.detectedTrack, "finance");
  assert.match(chatJson.reply, /Depreciation|Net Income|Cash/i);
  assert.ok(Array.isArray(chatJson.citations) && chatJson.citations.length > 0);
});
