const express = require("express");
const router = new express.Router();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs"); //encryption
const jwt = require("jsonwebtoken"); //session store
const User = require("../models/user");
const Question = require("../models/question");
const Answer = require("../models/answer");
const { sortByQuestions, sortByAnswers } = require("../functions/sortMethods");
const connectDB = require("../db/mongoose");

function getJwtSecret() {
  return process.env.JWT_SECRET || "Mylittlesecret";
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseReferer(req) {
  if (!req.headers.referer) {
    return null;
  }
  try {
    return new URL(req.headers.referer);
  } catch (err) {
    return null;
  }
}

function decodeCategory(raw) {
  if (!raw) {
    return "";
  }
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
  const stoppingIndex = Math.min(users.length, 5);
  const most_questions_asked = [];
  const most_answers_given = [];

  for (let i = 0; i < stoppingIndex; i++) {
    most_questions_asked.push({
      username: usersByQuestions[i].username,
      index: i + 1,
    });
    most_answers_given.push({
      username: usersByAnswers[i].username,
      index: i + 1,
    });
  }

  return { most_questions_asked, most_answers_given };
}

async function renderQuestionsPage(req, res, { userId, disabled }) {
  const category = decodeCategory(req.query.cat);
  if (!category) {
    return res.redirect(userId ? `/cards/${encodeURIComponent(userId)}` : "/cards");
  }

  await connectDB();

  const [questions, users] = await Promise.all([
    Question.find({ category }),
    User.find({}),
  ]);

  const { most_questions_asked, most_answers_given } = getLeaderboards(users);
  const questions_arr = questions.map((question, idx) => ({
    q_id: question._id.valueOf(),
    q_txt: question.question,
    index: idx + 1,
    disabled,
  }));

  return res.render("questions", {
    title: category,
    disabled,
    questions_arr,
    most_questions_asked,
    most_answers_given,
    userId: userId || "",
  });
}

async function renderAnswersPage(req, res, { userId, disabled }) {
  const qId = req.query.q_id ? String(req.query.q_id).trim() : "";
  if (!mongoose.Types.ObjectId.isValid(qId)) {
    return res.status(400).send("Invalid question ID");
  }

  await connectDB();

  const questionObjectId = new mongoose.Types.ObjectId(qId);
  const question = await Question.findById(questionObjectId);
  if (!question) {
    return res.status(404).send("Question not found");
  }

  const answers = await Answer.find({ ref_question: questionObjectId });
  const authorIds = answers
    .map((item) => item.answer && item.answer.author)
    .filter(Boolean);
  const authors = authorIds.length
    ? await User.find({ _id: { $in: authorIds } })
    : [];
  const authorMap = new Map(
    authors.map((author) => [author._id.toString(), author.username])
  );

  const answers_list = answers.map((item) => {
    const authorId =
      item.answer && item.answer.author ? item.answer.author.toString() : "";
    return {
      ans_txt: item.answer ? item.answer.answer_txt : "",
      author: authorMap.get(authorId) || "Anonymous",
    };
  });

  return res.render("answers", {
    disabled,
    q_txt: question.question,
    answers_list,
    no_of_answers: answers.length,
    q_id: qId,
    userId: userId || "",
    category: decodeCategory(req.query.cat) || question.category || "",
  });
}

router.get("/", (req, res) => {
  res.render("intro");
});

router.get("/login", (req, res) => {
  res.render("login");
});

router.get("/register", (req, res) => {
  res.render("register");
});

router.get("/cards/:userId", (req, res) => {
  res.render("cards", { userId: req.params.userId });
});

router.get("/cards", (req, res) => {
  res.render("cards", { userId: "" });
});

router.get(
  "/questions",
  asyncHandler(async (req, res) => {
    await renderQuestionsPage(req, res, { userId: "", disabled: "disabled" });
  })
);

router.get(
  "/questions/:userid",
  asyncHandler(async (req, res) => {
    await renderQuestionsPage(req, res, {
      userId: req.params.userid,
      disabled: "",
    });
  })
);

router.get(
  "/answers",
  asyncHandler(async (req, res) => {
    await renderAnswersPage(req, res, { userId: "", disabled: "disabled" });
  })
);

router.get(
  "/answers/:id",
  asyncHandler(async (req, res) => {
    await renderAnswersPage(req, res, { userId: req.params.id, disabled: "" });
  })
);

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    await connectDB();

    const username = req.body.username ? String(req.body.username).trim() : "";
    const email = req.body.email
      ? String(req.body.email).trim().toLowerCase()
      : "";
    const password = req.body.password ? String(req.body.password) : "";

    if (!username || !email || !password) {
      return res.render("register", { error: "All fields are required" });
    }

    if (password.length < 6) {
      return res.render("register", {
        error: "Minimum length of the password must be 6",
      });
    }

    const [emailExist, usernameExists] = await Promise.all([
      User.findOne({ email }),
      User.findOne({ username }),
    ]);

    if (emailExist) {
      return res.render("register", { error: "Email already exists" });
    }
    if (usernameExists) {
      return res.render("register", {
        error: "This username is already taken",
      });
    }

    const salt = await bcrypt.genSalt(7);
    const hashPassword = await bcrypt.hash(password, salt);
    const user = new User({
      username,
      email,
      password: hashPassword,
    });

    try {
      const savedUser = await user.save();
      const token = jwt.sign({ _id: savedUser._id }, getJwtSecret());
      res.header("auth-token", token);
      return res.redirect(`/cards/${savedUser._id.valueOf()}`);
    } catch (e) {
      if (e && e.code === 11000) {
        return res.render("register", { error: "Email already exists" });
      }
      return res.status(400).send(e.message || "Registration failed");
    }
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    await connectDB();

    const email = req.body.email
      ? String(req.body.email).trim().toLowerCase()
      : "";
    const password = req.body.password ? String(req.body.password) : "";

    if (!email || !password) {
      return res.render("login", { error: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.render("login", { error: "No such email exists" });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.render("login", { error: "Invalid password" });
    }

    const token = jwt.sign({ _id: user._id }, getJwtSecret());
    res.header("auth-token", token);
    return res.redirect(`/cards/${user._id.valueOf()}`);
  })
);

router.post("/cards", (req, res) => {
  const category = req.body.category ? String(req.body.category).trim() : "";
  const refererUrl = parseReferer(req);
  const userId =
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
    await connectDB();

    const refererUrl = parseReferer(req);
    const userId =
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

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.redirect("/login");
    }

    if (!questionText) {
      return res.redirect(
        `/questions/${encodeURIComponent(userId)}?cat=${encodeURIComponent(
          category
        )}`
      );
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const question = new Question({
      question: questionText,
      category,
      owner: userObjectId,
    });

    await question.save();
    await User.findByIdAndUpdate(userObjectId, {
      $inc: { question_count: 1 },
    });

    return res.redirect(
      `/questions/${encodeURIComponent(userId)}?cat=${encodeURIComponent(
        category
      )}`
    );
  })
);

router.post(
  "/answers",
  asyncHandler(async (req, res) => {
    await connectDB();

    const qId = req.body.q_id ? String(req.body.q_id).trim() : "";
    if (!mongoose.Types.ObjectId.isValid(qId)) {
      return res.status(400).send("Invalid question ID");
    }

    const question = await Question.findById(new mongoose.Types.ObjectId(qId));
    if (!question) {
      return res.status(404).send("Question not found");
    }

    const refererUrl = parseReferer(req);
    const userId =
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
    if (category) {
      params.set("cat", category);
    }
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
    await connectDB();

    const refererUrl = parseReferer(req);
    const qId =
      (req.body.q_id && String(req.body.q_id).trim()) ||
      (refererUrl ? refererUrl.searchParams.get("q_id") || "" : "");
    const userId =
      (req.body.userId && String(req.body.userId).trim()) ||
      (refererUrl ? extractUserIdFromPath(refererUrl.pathname, "/answers") : "");
    const category = decodeCategory(
      req.body.category || (refererUrl && refererUrl.searchParams.get("cat"))
    );
    const answerText = req.body.answer ? String(req.body.answer).trim() : "";

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.redirect("/login");
    }
    if (!mongoose.Types.ObjectId.isValid(qId)) {
      return res.status(400).send("Invalid question ID");
    }

    const params = new URLSearchParams();
    if (category) {
      params.set("cat", category);
    }
    params.set("q_id", qId);
    const redirectTarget = `/answers/${encodeURIComponent(
      userId
    )}?${params.toString()}`;

    if (!answerText) {
      return res.redirect(redirectTarget);
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const questionObjectId = new mongoose.Types.ObjectId(qId);

    const answer = new Answer({
      ref_question: questionObjectId,
      answer: {
        answer_txt: answerText,
        author: userObjectId,
      },
    });

    await answer.save();
    await User.findByIdAndUpdate(userObjectId, {
      $inc: { answer_count: 1 },
    });

    return res.redirect(redirectTarget);
  })
);

module.exports = router;
