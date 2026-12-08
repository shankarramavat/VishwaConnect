const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

const app = require("../api/index");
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

test("Express app renders public pages and handles redirects cleanly", async (t) => {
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

  const health = await request(server, "GET", "/health");
  assert.equal(health.status, 200);
  const healthJson = JSON.parse(health.body);
  assert.equal(healthJson.ok, true);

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

  const makeRes = () => {
    const res = {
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
    };
    return res;
  };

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

test("DB-backed GET routes render questions, leaderboards, and answers cleanly", async (t) => {
  const mongoose = require("mongoose");
  const User = require("../src/models/user");
  const Question = require("../src/models/question");
  const Answer = require("../src/models/answer");

  const user1Id = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
  const user2Id = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");
  const q1Id = new mongoose.Types.ObjectId("507f1f77bcf86cd799439021");

  const origReadyStateDesc = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const origQuestionFind = Object.getOwnPropertyDescriptor(Question, "find");
  const origQuestionFindById = Object.getOwnPropertyDescriptor(
    Question,
    "findById"
  );
  const origUserFind = Object.getOwnPropertyDescriptor(User, "find");
  const origAnswerFind = Object.getOwnPropertyDescriptor(Answer, "find");

  Object.defineProperty(mongoose.connection, "readyState", {
    value: 1,
    configurable: true,
  });
  Question.find = async () => [
    { _id: q1Id, question: "How is hostel WiFi?", category: "Hostel" },
  ];
  User.find = async (query) => {
    if (query && query._id && query._id.$in) {
      return [{ _id: user2Id, username: "bob" }];
    }
    return [
      { _id: user1Id, username: "alice", question_count: 10, answer_count: 1 },
      { _id: user2Id, username: "bob", question_count: 2, answer_count: 20 },
    ];
  };
  Question.findById = async () => ({
    _id: q1Id,
    question: "How is hostel WiFi?",
    category: "Hostel",
  });
  Answer.find = async () => [
    { answer: { answer_txt: "Works great in Block A", author: user2Id } },
    { answer: { answer_txt: "Check router settings", author: null } },
  ];

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });
  t.after(() => {
    const restore = (obj, key, desc) => {
      if (desc) {
        Object.defineProperty(obj, key, desc);
      } else {
        delete obj[key];
      }
    };
    restore(mongoose.connection, "readyState", origReadyStateDesc);
    restore(Question, "find", origQuestionFind);
    restore(Question, "findById", origQuestionFindById);
    restore(User, "find", origUserFind);
    restore(Answer, "find", origAnswerFind);

    return new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    });
  });

  const qRes = await request(server, "GET", "/questions?cat=Hostel");
  assert.equal(qRes.status, 200);
  assert.match(qRes.body, /How is hostel WiFi\?/);
  // Inquisitive Rankers should list alice as #1, Solutionists should list bob as #1
  const rankersSection = qRes.body.split("Solutionists")[0];
  const solutionistsSection = qRes.body.split("Solutionists")[1];
  assert.match(rankersSection, /1\. alice/);
  assert.match(solutionistsSection, /1\. bob/);

  const aRes = await request(server, "GET", `/answers?q_id=${q1Id.toString()}`);
  assert.equal(aRes.status, 200);
  assert.match(aRes.body, /2 Answers/);
  assert.match(aRes.body, /Works great in Block A/);
  assert.match(aRes.body, /bob/);
  assert.match(aRes.body, /Anonymous/);

  const badAns = await request(server, "GET", "/answers?q_id=not-an-objectid");
  assert.equal(badAns.status, 400);
});

