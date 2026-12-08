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

test("Login gate protects ecosystem routes while keeping landing/login/register public", async (t) => {
  stubStore(t, {
    checkHealth: async () => ({
      dbConfigured: true,
      dbBackend: "postgres",
      dbConnected: true,
    }),
    getEcosystemStats: async () => ({
      questions: 4,
      hackathons: 3,
      startups: 3,
      mentors: 3,
      blogs: 3,
      members: 10,
    }),
    listHackathons: async () => [],
  });

  const server = await startTestServer(t);

  for (const publicRoute of ["/", "/login", "/register", "/health"]) {
    const res = await request(server, "GET", publicRoute);
    assert.equal(res.status, 200, `Expected 200 on ${publicRoute}`);
  }

  for (const protectedRoute of [
    "/placement",
    "/resources",
    "/gov-jobs",
    "/people",
    "/chat",
    "/hackathons",
    "/startups",
    "/mentors",
    "/blogs",
    "/cards",
    "/questions?cat=Hostel",
    "/dashboard",
    "/profile",
  ]) {
    const res = await request(server, "GET", protectedRoute);
    assert.equal(res.status, 302, `Expected 302 login redirect on ${protectedRoute}`);
    assert.match(res.headers.location, /^\/login\?next=/);
  }
});

test("Authenticated students can explore all domains, resources, gov jobs, LinkedIn peers, and private chat", async (t) => {
  const user1Id = "507f1f77bcf86cd799439011";
  const user2Id = "507f1f77bcf86cd799439012";
  const q1Id = "507f1f77bcf86cd799439021";
  const passwordHash = await bcrypt.hash("secret123", 4);

  let sentChat = null;
  let createdResource = null;
  let createdGovJob = null;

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
          country: "India",
          skills: "Python, DSA",
          target_domain: "AI / ML & Data Science",
          linkedin_url: "https://linkedin.com/in/aarav",
          xp: 50,
          question_count: 1,
          answer_count: 2,
        };
      }
      if (id === user2Id) {
        return {
          id: user2Id,
          username: "meera",
          email: "meera@uni.edu",
          role: "student",
          college: "MIT",
          country: "United States",
          skills: "React, Node.js",
          target_domain: "Full-Stack Web Development",
          linkedin_url: "https://linkedin.com/in/meera",
          xp: 90,
          question_count: 3,
          answer_count: 5,
        };
      }
      return null;
    },
    findUserByEmail: async (email) =>
      email === "aarav@college.edu"
        ? {
            id: user1Id,
            username: "aarav",
            email: "aarav@college.edu",
            password: passwordHash,
          }
        : null,
    listDomainResources: async () => [
      {
        id: "res_1",
        domain: "AI / ML & Data Science",
        resource_type: "YouTube",
        is_paid: false,
        price_label: "Free",
        title: "Andrej Karpathy Zero to Hero",
        provider: "YouTube",
        level: "Zero → Hero",
        url: "https://youtube.com",
        description: "Neural nets from scratch",
        upvotes: 48,
      },
      {
        id: "res_2",
        domain: "AI / ML & Data Science",
        resource_type: "Paid Course",
        is_paid: true,
        price_label: "Paid · $49/mo",
        title: "DeepLearning.AI Specialization",
        provider: "Coursera",
        level: "Certificate",
        url: "https://coursera.org",
        description: "Graded labs",
        upvotes: 26,
      },
    ],
    createDomainResource: async (payload) => {
      createdResource = payload;
      return { id: "res_3", ...payload };
    },
    listGovJobs: async () => [
      {
        id: "gov_1",
        country: "India",
        agency: "ISRO",
        role_title: "Scientist / Engineer SC",
        category: "Defense & Space",
        eligibility: "B.Tech",
        cycle: "Annual",
        official_url: "https://isro.gov.in",
        summary: "Central engineering role",
      },
    ],
    createGovJob: async (payload) => {
      createdGovJob = payload;
      return { id: "gov_2", ...payload };
    },
    listPeers: async () => [
      {
        id: user2Id,
        username: "meera",
        role: "student",
        college: "MIT",
        country: "United States",
        skills: "React, Node.js",
        target_domain: "Full-Stack Web Development",
        linkedin_url: "https://linkedin.com/in/meera",
        bio: "Building web apps",
        xp: 90,
      },
    ],
    listChatConversations: async () => [
      {
        peer_id: user2Id,
        peer_name: "meera",
        last_body: "Hey, ready for the hackathon?",
        unread_count: 1,
      },
    ],
    getPrivateMessages: async () => [
      {
        id: "pm_1",
        sender_id: user2Id,
        receiver_id: user1Id,
        sender_name: "meera",
        body: "Hey, ready for the hackathon?",
      },
    ],
    sendPrivateMessage: async (payload) => {
      sentChat = payload;
      return { id: "pm_2", ...payload, created_at: new Date() };
    },
    getRoadmapProgress: async () => ["dsa-1"],
    listInterviewExperiences: async () => [],
    listHackathons: async () => [],
    listHackathonTeams: async () => [],
    listStartups: async () => [],
    listProjects: async () => [],
    listMentors: async () => [],
    listBlogs: async () => [
      {
        id: "blog_01",
        title: "Zero to First SWE Internship",
        category: "Placement Prep",
        read_time: "6 min read",
        tags: "DSA",
        summary: "Guide",
        content: "Content",
        author_name: "Arjun",
        upvotes: 10,
        comment_count: 0,
      },
    ],
    findBlogById: async () => ({
      id: "blog_01",
      title: "Zero to First SWE Internship",
      category: "Placement Prep",
      read_time: "6 min read",
      tags: "DSA",
      content: "Paragraph one.",
      author_name: "Arjun",
      upvotes: 10,
    }),
    listComments: async () => [],
    findQuestionsByCategory: async () => [
      {
        id: q1Id,
        question: "How is hostel WiFi?",
        category: "Hostel",
        author_name: "meera",
        answer_count: 1,
      },
    ],
    listUsers: async () => [
      { id: user1Id, username: "aarav", question_count: 10, answer_count: 1, xp: 50 },
      { id: user2Id, username: "meera", question_count: 2, answer_count: 20, xp: 90 },
    ],
    findQuestionById: async (id) =>
      id === q1Id
        ? { id: q1Id, question: "How is hostel WiFi?", category: "Hostel", author_name: "meera" }
        : null,
    findAnswersByQuestion: async () => [
      {
        id: "507f1f77bcf86cd799439041",
        ans_txt: "Works great in Block A",
        author: "meera",
        author_affiliation: "MIT",
        upvotes: 4,
        comments: [],
        comment_count: 0,
      },
    ],
    getUserDashboardData: async () => ({
      bookmarks: [],
      mentorRequests: [],
      teamRequests: [],
      applications: [],
      completedSteps: ["dsa-1"],
    }),
  });

  const server = await startTestServer(t);
  const cookieHeader = `vc_token=${encodeURIComponent(signUserToken(user1Id))}`;

  for (const route of [
    "/placement",
    "/resources",
    "/gov-jobs",
    "/people",
    "/chat",
    `/chat/${user2Id}`,
    "/hackathons",
    "/startups",
    "/mentors",
    "/blogs",
    "/blogs/blog_01",
    "/cards",
    "/questions?cat=Hostel",
    `/answers?q_id=${q1Id}`,
    "/dashboard",
    "/profile",
  ]) {
    const res = await request(server, "GET", route, {
      headers: { cookie: cookieHeader },
    });
    assert.ok(
      res.status === 200 || (route === "/chat" && res.status === 302),
      `Expected 200 (or /chat redirect) on ${route}, got ${res.status}`
    );
  }

  const resourcesRes = await request(server, "GET", "/resources", {
    headers: { cookie: cookieHeader },
  });
  assert.match(resourcesRes.body, /Andrej Karpathy Zero to Hero/);
  assert.match(resourcesRes.body, /DeepLearning\.AI Specialization/);

  const govRes = await request(server, "GET", "/gov-jobs", {
    headers: { cookie: cookieHeader },
  });
  assert.match(govRes.body, /ISRO/);
  assert.match(govRes.body, /United States/);

  const peopleRes = await request(server, "GET", "/people", {
    headers: { cookie: cookieHeader },
  });
  assert.match(peopleRes.body, /https:\/\/linkedin\.com\/in\/meera/);
  assert.match(peopleRes.body, /Chat Privately/);

  const chatApiRes = await request(
    server,
    "POST",
    `/api/chat/${user2Id}/messages`,
    {
      body: JSON.stringify({ message: "Let's study System Design together!" }),
      headers: {
        "content-type": "application/json",
        cookie: cookieHeader,
      },
    }
  );
  assert.equal(chatApiRes.status, 200);
  assert.deepEqual(sentChat, {
    senderId: user1Id,
    receiverId: user2Id,
    body: "Let's study System Design together!",
  });

  const postRes = await request(server, "POST", "/resources", {
    body: "domain=Cybersecurity&resource_type=YouTube&title=NetworkChuck&url=https%3A%2F%2Fyoutube.com",
    headers: { cookie: cookieHeader },
  });
  assert.equal(postRes.status, 302);
  assert.equal(createdResource.title, "NetworkChuck");

  const postGov = await request(server, "POST", "/gov-jobs", {
    body: "country=United+States&agency=NASA&role_title=Pathways+Intern",
    headers: { cookie: cookieHeader },
  });
  assert.equal(postGov.status, 302);
  assert.equal(createdGovJob.agency, "NASA");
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
