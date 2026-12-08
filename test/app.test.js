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
