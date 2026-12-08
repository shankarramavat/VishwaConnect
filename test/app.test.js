const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("../src/functions/jwt");

const app = require("../src/app");
const store = require("../src/db/store");
const verifyToken = require("../src/functions/verifyToken");
const { sortByQuestions, sortByAnswers } = require("../src/functions/sortMethods");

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

test("Express app renders public pages and handles redirects cleanly", async (t) => {
  stubStore(t, {
    checkHealth: async () => ({
      dbConfigured: true,
      dbBackend: "postgres",
      dbConnected: true,
    }),
  });
  const server = await startTestServer(t);

  const health = await request(server, "GET", "/health");
  assert.equal(health.status, 200);
  const healthJson = JSON.parse(health.body);
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.dbConnected, true);

  const home = await request(server, "GET", "/");
  assert.equal(home.status, 200);
  assert.match(home.body, /VishwaConnect/);
  assert.match(home.body, /<iframe\b/);
  assert.doesNotMatch(home.body, /<iframehttps/);
  assert.match(home.body, /href="\/css\/footer\.css"/);

  const login = await request(server, "GET", "/login");
  assert.equal(login.status, 200);
  assert.match(login.body, /href="\/css\/login\.css"/);

  const register = await request(server, "GET", "/register");
  assert.equal(register.status, 200);
  assert.match(register.body, /href="\/css\/register\.css"/);
  assert.match(register.body, /src="\/images\/user1\.png"/);

  const cards = await request(server, "GET", "/cards/507f1f77bcf86cd799439011");
  assert.equal(cards.status, 200);
  const formCloseCount = (cards.body.match(/<\/form>/g) || []).length;
  assert.equal(formCloseCount, 8);
  assert.doesNotMatch(cards.body, /\\images|images\\/);

  const postCardsNoReferer = await request(server, "POST", "/cards", {
    body: "category=Web+Development&userId=507f1f77bcf86cd799439011",
  });
  assert.equal(postCardsNoReferer.status, 302);
  assert.equal(
    postCardsNoReferer.headers.location,
    "/questions/507f1f77bcf86cd799439011?cat=Web%20Development"
  );

  const postCardsWithReferer = await request(server, "POST", "/cards", {
    body: "category=Hostel",
    headers: {
      referer: "https://vishwaconnect.vercel.app/cards/507f1f77bcf86cd799439011",
    },
  });
  assert.equal(postCardsWithReferer.status, 302);
  assert.equal(
    postCardsWithReferer.headers.location,
    "/questions/507f1f77bcf86cd799439011?cat=Hostel"
  );
});

test("sortMethods sort independently without mutating original array when copied", () => {
  const users = [
    { username: "alice", question_count: 10, answer_count: 1 },
    { username: "bob", question_count: 2, answer_count: 20 },
  ];

  const byQ = [...users].sort(sortByQuestions).reverse();
  const byA = [...users].sort(sortByAnswers).reverse();

  assert.equal(byQ[0].username, "alice");
  assert.equal(byA[0].username, "bob");
});

test("verifyToken validates auth-token header correctly", () => {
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

test("DB-backed GET and POST routes handle questions, answers, and leaderboards cleanly", async (t) => {
  const user1Id = "507f1f77bcf86cd799439011";
  const user2Id = "507f1f77bcf86cd799439012";
  const q1Id = "507f1f77bcf86cd799439021";

  let createdQuestion = null;
  let createdAnswer = null;

  stubStore(t, {
    findQuestionsByCategory: async () => [
      { id: q1Id, question: "How is hostel WiFi?", category: "Hostel" },
    ],
    listUsers: async () => [
      { id: user1Id, username: "alice", question_count: 10, answer_count: 1 },
      { id: user2Id, username: "bob", question_count: 2, answer_count: 20 },
    ],
    findQuestionById: async (id) =>
      id === q1Id
        ? { id: q1Id, question: "How is hostel WiFi?", category: "Hostel" }
        : null,
    findUserById: async (id) =>
      id === user1Id ? { id: user1Id, username: "alice" } : null,
    findAnswersByQuestion: async () => [
      { ans_txt: "Works great in Block A", author: "bob" },
      { ans_txt: "Check router settings", author: "Anonymous" },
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
  const rankersSection = qRes.body.split("Solutionists")[0];
  const solutionistsSection = qRes.body.split("Solutionists")[1];
  assert.match(rankersSection, /1\. alice/);
  assert.match(solutionistsSection, /1\. bob/);

  const aRes = await request(server, "GET", `/answers?q_id=${q1Id}`);
  assert.equal(aRes.status, 200);
  assert.match(aRes.body, /2 Answers/);
  assert.match(aRes.body, /Works great in Block A/);
  assert.match(aRes.body, /bob/);
  assert.match(aRes.body, /Anonymous/);

  const badAns = await request(server, "GET", "/answers?q_id=not-an-objectid");
  assert.equal(badAns.status, 400);

  const postQuestion = await request(server, "POST", "/questions", {
    body: `userId=${user1Id}&category=Hostel&question=Is+mess+open%3F`,
  });
  assert.equal(postQuestion.status, 302);
  assert.equal(
    postQuestion.headers.location,
    `/questions/${user1Id}?cat=Hostel`
  );
  assert.deepEqual(createdQuestion, {
    question: "Is mess open?",
    category: "Hostel",
    ownerId: user1Id,
  });

  const postAnswer = await request(server, "POST", "/answer_qn", {
    body: `userId=${user1Id}&q_id=${q1Id}&category=Hostel&answer=Yes+open+till+10pm`,
  });
  assert.equal(postAnswer.status, 302);
  assert.equal(
    postAnswer.headers.location,
    `/answers/${user1Id}?cat=Hostel&q_id=${q1Id}`
  );
  assert.deepEqual(createdAnswer, {
    questionId: q1Id,
    answerTxt: "Yes open till 10pm",
    authorId: user1Id,
  });
});
