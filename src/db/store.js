const mongoose = require("mongoose");
const connectMongo = require("./mongoose");
const postgres = require("./postgres");
const User = require("../models/user");
const Question = require("../models/question");
const Answer = require("../models/answer");

function getBackendType() {
  if (process.env.DATABASE_URL || process.env.POSTGRES_URL) {
    return "postgres";
  }
  if (process.env.MONGODB_URL || process.env.MONGODB_URI) {
    return "mongodb";
  }
  return "unconfigured";
}

function isConfigured() {
  return getBackendType() !== "unconfigured";
}

function requireBackend() {
  const backend = getBackendType();
  if (backend === "unconfigured") {
    throw new Error(
      "Database is not configured. Set DATABASE_URL (Postgres) or MONGODB_URL (MongoDB)."
    );
  }
  return backend;
}

async function checkHealth() {
  const backend = getBackendType();
  if (backend === "unconfigured") {
    return { dbConfigured: false, dbBackend: "unconfigured", dbConnected: false };
  }
  if (backend === "postgres") {
    try {
      await postgres.ping();
      return { dbConfigured: true, dbBackend: "postgres", dbConnected: true };
    } catch (err) {
      return { dbConfigured: true, dbBackend: "postgres", dbConnected: false };
    }
  }
  return {
    dbConfigured: true,
    dbBackend: "mongodb",
    dbConnected: mongoose.connection.readyState === 1,
  };
}

async function findUserById(id) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findUserById(id);
  }
  await connectMongo();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  const user = await User.findById(new mongoose.Types.ObjectId(id));
  return user
    ? {
        id: user._id.valueOf().toString(),
        username: user.username,
        email: user.email,
        password: user.password,
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
      }
    : null;
}

async function findUserByEmail(email) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findUserByEmail(email);
  }
  await connectMongo();
  const user = await User.findOne({ email: email.toLowerCase() });
  return user
    ? {
        id: user._id.valueOf().toString(),
        username: user.username,
        email: user.email,
        password: user.password,
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
      }
    : null;
}

async function findUserByUsername(username) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findUserByUsername(username);
  }
  await connectMongo();
  const user = await User.findOne({ username });
  return user
    ? {
        id: user._id.valueOf().toString(),
        username: user.username,
        email: user.email,
        password: user.password,
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
      }
    : null;
}

async function createUser({ username, email, passwordHash }) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.createUser({ username, email, passwordHash });
  }
  await connectMongo();
  const user = new User({
    username,
    email: email.toLowerCase(),
    password: passwordHash,
  });
  const savedUser = await user.save();
  return {
    id: savedUser._id.valueOf().toString(),
    username: savedUser.username,
    email: savedUser.email,
    question_count: savedUser.question_count || 0,
    answer_count: savedUser.answer_count || 0,
  };
}

async function listUsers() {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.listUsers();
  }
  await connectMongo();
  const users = await User.find({});
  return users.map((u) => ({
    id: u._id.valueOf().toString(),
    username: u.username,
    question_count: u.question_count || 0,
    answer_count: u.answer_count || 0,
  }));
}

async function findQuestionsByCategory(category) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findQuestionsByCategory(category);
  }
  await connectMongo();
  const questions = await Question.find({ category });
  return questions.map((q) => ({
    id: q._id.valueOf().toString(),
    question: q.question,
    category: q.category,
    owner_id: q.owner ? q.owner.toString() : null,
  }));
}

async function findQuestionById(id) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findQuestionById(id);
  }
  await connectMongo();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  const q = await Question.findById(new mongoose.Types.ObjectId(id));
  return q
    ? {
        id: q._id.valueOf().toString(),
        question: q.question,
        category: q.category,
        owner_id: q.owner ? q.owner.toString() : null,
      }
    : null;
}

async function createQuestion({ question, category, ownerId }) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.createQuestion({ question, category, ownerId });
  }
  await connectMongo();
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const doc = new Question({
    question,
    category,
    owner: ownerObjectId,
  });
  const saved = await doc.save();
  await User.findByIdAndUpdate(ownerObjectId, { $inc: { question_count: 1 } });
  return {
    id: saved._id.valueOf().toString(),
    question: saved.question,
    category: saved.category,
    owner_id: ownerId,
  };
}

async function findAnswersByQuestion(questionId) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findAnswersByQuestion(questionId);
  }
  await connectMongo();
  const questionObjectId = new mongoose.Types.ObjectId(questionId);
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
  return answers.map((item) => {
    const authorId =
      item.answer && item.answer.author ? item.answer.author.toString() : "";
    return {
      ans_txt: item.answer ? item.answer.answer_txt : "",
      author: authorMap.get(authorId) || "Anonymous",
    };
  });
}

async function createAnswer({ questionId, answerTxt, authorId }) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.createAnswer({ questionId, answerTxt, authorId });
  }
  await connectMongo();
  const questionObjectId = new mongoose.Types.ObjectId(questionId);
  const authorObjectId = new mongoose.Types.ObjectId(authorId);
  const doc = new Answer({
    ref_question: questionObjectId,
    answer: {
      answer_txt: answerTxt,
      author: authorObjectId,
    },
  });
  const saved = await doc.save();
  await User.findByIdAndUpdate(authorObjectId, { $inc: { answer_count: 1 } });
  return {
    id: saved._id.valueOf().toString(),
    ref_question: questionId,
    answer_txt: answerTxt,
    author_id: authorId,
  };
}

module.exports = {
  getBackendType,
  isConfigured,
  checkHealth,
  findUserById,
  findUserByEmail,
  findUserByUsername,
  createUser,
  listUsers,
  findQuestionsByCategory,
  findQuestionById,
  createQuestion,
  findAnswersByQuestion,
  createAnswer,
};
