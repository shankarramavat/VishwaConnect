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

test("Ecosystem pages render cleanly with adaptive theme and navigation", async (t) => {
  stubStore(t, {
    checkHealth: async () => ({
      dbConfigured: true,
      dbBackend: "postgres",
      dbConnected: true,
    }),
    getEcosystemStats: async () => ({
      questions: 12,
      hackathons: 4,
      startups: 5,
      mentors: 3,
      blogs: 6,
      members: 20,
    }),
    listBlogs: async () => [
      {
        id: "blog_01",
        title: "Zero to First SWE Internship",
        category: "Placement Prep",
        read_time: "6 min read",
        tags: "DSA, Resume",
        summary: "Step by step guide",
        content: "Paragraph one.\n\nParagraph two.",
        author_name: "Arjun",
        upvotes: 10,
        comment_count: 1,
      },
    ],
    findBlogById: async (id) =>
      id === "blog_01"
        ? {
            id: "blog_01",
            title: "Zero to First SWE Internship",
            category: "Placement Prep",
            read_time: "6 min read",
            tags: "DSA, Resume",
            summary: "Step by step guide",
            content: "Paragraph one.\n\nParagraph two.",
            author_name: "Arjun",
            upvotes: 10,
          }
        : null,
    listComments: async () => [
      { author_name: "Meera", body: "Super helpful!", created_at: new Date() },
    ],
    listHackathons: async () => [
      {
        id: "hack_1",
        title: "Global Student AI Hack",
        organizer: "Open Builders",
        mode: "Online · Global",
        domain: "AI/ML",
        prize: "$10,000",
        deadline: "2026-12-28",
        event_date: "Jan 10",
        link: "https://devpost.com",
        description: "Build AI copilots.",
      },
    ],
    listHackathonTeams: async () => [
      {
        id: "team_1",
        hackathon_title: "Global Student AI Hack",
        role_needed: "Frontend",
        my_skills: "Python, ML",
        timezone: "IST",
        contact: "@aarav",
        notes: "Need UI partner",
        author_name: "Aarav",
        join_requests_count: 1,
      },
    ],
    listStartups: async () => [
      {
        id: "st_1",
        company: "CampusFlow AI",
        stage: "Seed",
        role_title: "Full-Stack Intern",
        role_type: "Internship · Remote",
        compensation: "₹18k/mo",
        skills: "Node.js, Postgres",
        location: "Remote",
        apply_url: "mailto:hi@campusflow.example.com",
        description: "Build student tools.",
        author_name: "Rohan",
        applicants_count: 2,
      },
    ],
    listProjects: async () => [
      {
        id: "proj_1",
        title: "MessPulse",
        stack: "Node.js, Postgres",
        looking_for: "UI Contributor",
        repo_url: "https://github.com/shankarramavat",
        summary: "Campus mess tracker.",
        author_name: "Sid",
        upvotes: 7,
      },
    ],
    listMentors: async () => [
      {
        id: "m_1",
        name: "Dr. Kavita",
        headline: "ML Researcher",
        domain: "Research & AI/ML",
        affiliation: "AI Lab",
        availability: "Sat 5 PM",
        topics: "Paper Reading, SOP",
        bio: "Mentors undergrads.",
      },
    ],
    listInterviewExperiences: async () => [
      {
        id: "exp_1",
        company: "Atlassian",
        role: "SDE Intern",
        difficulty: "Medium",
        outcome: "Selected",
        rounds: "OA + 2 Tech",
        tips: "Practice clean LLD.",
        author_name: "Rohan",
        upvotes: 5,
      },
    ],
    getRoadmapProgress: async () => [],
  });

  const server = await startTestServer(t);

  for (const route of [
    "/",
    "/login",
    "/register",
    "/cards",
    "/placement",
    "/hackathons",
    "/startups",
    "/mentors",
    "/blogs",
    "/blogs/blog_01",
  ]) {
    const res = await request(server, "GET", route);
    assert.equal(res.status, 200, `Expected 200 on ${route}`);
    assert.match(res.body, /theme-toggle/);
    assert.match(res.body, /\/css\/ecosystem\.css/);
  }

  const cards = await request(server, "GET", "/cards/507f1f77bcf86cd799439011");
  assert.equal(cards.status, 200);
  const formCloseCount = (cards.body.match(/<\/form>/g) || []).length;
  assert.equal(formCloseCount, 9);
  assert.match(cards.body, /Hostel/);
  assert.match(cards.body, /Canteen/);

  const postCards = await request(server, "POST", "/cards", {
    body: "category=Web+Development&userId=507f1f77bcf86cd799439011",
  });
  assert.equal(postCards.status, 302);
  assert.equal(
    postCards.headers.location,
    "/questions/507f1f77bcf86cd799439011?cat=Web%20Development"
  );
});

test("Cookie session auth protects dashboard/profile and enables interactive APIs", async (t) => {
  const userId = "507f1f77bcf86cd799439011";
  const passwordHash = await bcrypt.hash("secret123", 4);
  let toggledStep = null;
  let upvotedItem = null;
  let bookmarkedItem = null;

  stubStore(t, {
    findUserById: async (id) =>
      id === userId
        ? {
            id: userId,
            username: "aarav",
            email: "aarav@college.edu",
            password: passwordHash,
            role: "student",
            college: "VCACS",
            skills: "Node.js, React",
            xp: 45,
            question_count: 2,
            answer_count: 3,
          }
        : null,
    findUserByEmail: async (email) =>
      email === "aarav@college.edu"
        ? {
            id: userId,
            username: "aarav",
            email: "aarav@college.edu",
            password: passwordHash,
            role: "student",
            xp: 45,
          }
        : null,
    getUserDashboardData: async () => ({
      bookmarks: [],
      mentorRequests: [],
      teamRequests: [],
      applications: [],
      completedSteps: ["dsa-1"],
    }),
    toggleRoadmapStep: async (uid, stepId) => {
      toggledStep = { uid, stepId };
      return { completed: true };
    },
    toggleUpvote: async (uid, itemType, itemId) => {
      upvotedItem = { uid, itemType, itemId };
      return { upvoted: true, upvotes: 11 };
    },
    toggleBookmark: async (uid, itemType, itemId, title, url) => {
      bookmarkedItem = { uid, itemType, itemId, title, url };
      return { bookmarked: true };
    },
  });

  const server = await startTestServer(t);

  const unauthDash = await request(server, "GET", "/dashboard");
  assert.equal(unauthDash.status, 302);
  assert.match(unauthDash.headers.location, /^\/login\?next=/);

  const unauthApi = await request(server, "POST", "/api/roadmaps/toggle", {
    body: JSON.stringify({ stepId: "dsa-1" }),
    headers: { "content-type": "application/json" },
  });
  assert.equal(unauthApi.status, 401);

  const loginRes = await request(server, "POST", "/login", {
    body: "email=aarav%40college.edu&password=secret123",
  });
  assert.equal(loginRes.status, 302);
  const setCookieHeader = loginRes.headers["set-cookie"] || [];
  assert.ok(setCookieHeader.some((c) => c.startsWith("vc_token=")));

  const token = signUserToken(userId);
  const cookieHeader = `vc_token=${encodeURIComponent(token)}`;

  const dashRes = await request(server, "GET", "/dashboard", {
    headers: { cookie: cookieHeader },
  });
  assert.equal(dashRes.status, 200);
  assert.match(dashRes.body, /Welcome, aarav/);

  const toggleRes = await request(server, "POST", "/api/roadmaps/toggle", {
    body: JSON.stringify({ stepId: "dsa-2" }),
    headers: {
      "content-type": "application/json",
      cookie: cookieHeader,
    },
  });
  assert.equal(toggleRes.status, 200);
  assert.deepEqual(toggledStep, { uid: userId, stepId: "dsa-2" });

  const upvoteRes = await request(server, "POST", "/api/upvotes", {
    body: JSON.stringify({ itemType: "blog", itemId: "blog_01" }),
    headers: {
      "content-type": "application/json",
      cookie: cookieHeader,
    },
  });
  assert.equal(upvoteRes.status, 200);
  assert.deepEqual(upvotedItem, {
    uid: userId,
    itemType: "blog",
    itemId: "blog_01",
  });

  const bookmarkRes = await request(server, "POST", "/api/bookmarks", {
    body: JSON.stringify({
      itemType: "blog",
      itemId: "blog_01",
      title: "Zero to First SWE Internship",
      url: "/blogs/blog_01",
    }),
    headers: {
      "content-type": "application/json",
      cookie: cookieHeader,
    },
  });
  assert.equal(bookmarkRes.status, 200);
  assert.equal(bookmarkedItem.itemId, "blog_01");
});

test("Q&A leaderboards, questions, answers, and comments work cleanly", async (t) => {
  const user1Id = "507f1f77bcf86cd799439011";
  const user2Id = "507f1f77bcf86cd799439012";
  const q1Id = "507f1f77bcf86cd799439021";

  let createdQuestion = null;
  let createdAnswer = null;

  stubStore(t, {
    findQuestionsByCategory: async () => [
      {
        id: q1Id,
        question: "How is hostel WiFi?",
        category: "Hostel",
        author_name: "alice",
        answer_count: 2,
      },
    ],
    listUsers: async () => [
      {
        id: user1Id,
        username: "alice",
        question_count: 10,
        answer_count: 1,
        xp: 115,
      },
      {
        id: user2Id,
        username: "bob",
        question_count: 2,
        answer_count: 20,
        xp: 320,
      },
    ],
    findQuestionById: async (id) =>
      id === q1Id
        ? {
            id: q1Id,
            question: "How is hostel WiFi?",
            category: "Hostel",
            author_name: "alice",
          }
        : null,
    findUserById: async (id) =>
      id === user1Id ? { id: user1Id, username: "alice", xp: 115 } : null,
    findAnswersByQuestion: async () => [
      {
        id: "507f1f77bcf86cd799439041",
        ans_txt: "Works great in Block A",
        author: "bob",
        author_affiliation: "VCACS Pune",
        upvotes: 4,
        comments: [{ author_name: "alice", body: "Thanks!" }],
        comment_count: 1,
      },
      {
        id: "507f1f77bcf86cd799439042",
        ans_txt: "Check router settings",
        author: "Anonymous",
        author_affiliation: "Global Student Community",
        upvotes: 0,
        comments: [],
        comment_count: 0,
      },
    ],
    createQuestion: async (payload) => {
      createdQuestion = payload;
      return { id: q1Id, ...payload };
    },
    createAnswer: async (payload) => {
      createdAnswer = payload;
      return { id: "507f1f77bcf86cd799439031", ...payload };
    },
  });

  const server = await startTestServer(t);

  const qRes = await request(server, "GET", "/questions?cat=Hostel");
  assert.equal(qRes.status, 200);
  assert.match(qRes.body, /How is hostel WiFi\?/);
  const rankersSection = qRes.body.split("Inquisitive Rankers</h3>")[1].split("Solutionists</h3>")[0];
  const solutionistsSection = qRes.body.split("Solutionists</h3>")[1];
  assert.match(rankersSection, /1\. alice/);
  assert.match(solutionistsSection, /1\. bob/);

  const aRes = await request(server, "GET", `/answers?q_id=${q1Id}`);
  assert.equal(aRes.status, 200);
  assert.match(aRes.body, /2 Answers/);
  assert.match(aRes.body, /Works great in Block A/);
  assert.match(aRes.body, /bob/);
  assert.match(aRes.body, /Anonymous/);
  assert.match(aRes.body, /1 Comments/);

  const badAns = await request(server, "GET", "/answers?q_id=not-an-objectid");
  assert.equal(badAns.status, 400);

  const postQuestion = await request(server, "POST", "/questions", {
    body: `userId=${user1Id}&category=Hostel&question=Is+mess+open%3F`,
  });
  assert.equal(postQuestion.status, 302);
  assert.deepEqual(createdQuestion, {
    question: "Is mess open?",
    category: "Hostel",
    ownerId: user1Id,
  });

  const postAnswer = await request(server, "POST", "/answer_qn", {
    body: `userId=${user1Id}&q_id=${q1Id}&category=Hostel&answer=Yes+open+till+10pm`,
  });
  assert.equal(postAnswer.status, 302);
  assert.deepEqual(createdAnswer, {
    questionId: q1Id,
    answerTxt: "Yes open till 10pm",
    authorId: user1Id,
  });
});

test("sortMethods and verifyToken behave reliably", () => {
  const users = [
    { username: "alice", question_count: 10, answer_count: 1 },
    { username: "bob", question_count: 2, answer_count: 20 },
  ];

  const byQ = [...users].sort(sortByQuestions).reverse();
  const byA = [...users].sort(sortByAnswers).reverse();
  assert.equal(byQ[0].username, "alice");
  assert.equal(byA[0].username, "bob");

  const secret = process.env.JWT_SECRET || "Mylittlesecret";
  const token = jwt.sign({ _id: "507f1f77bcf86cd799439011" }, secret);

  const makeRes = () => ({
    statusCode: 200,
    body: "",
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(msg) {
      this.body = msg;
      return this;
    },
  });

  const resMissing = makeRes();
  verifyToken({ header: () => undefined }, resMissing, () => {
    throw new Error("Should not call next");
  });
  assert.equal(resMissing.statusCode, 401);

  const resInvalid = makeRes();
  verifyToken({ header: () => "bad-token" }, resInvalid, () => {
    throw new Error("Should not call next");
  });
  assert.equal(resInvalid.statusCode, 400);

  let nextCalled = false;
  const reqValid = { header: () => token };
  verifyToken(reqValid, makeRes(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(reqValid.user._id, "507f1f77bcf86cd799439011");
});
