const mongoose = require("mongoose");
const connectMongo = require("./mongoose");
const postgres = require("./postgres");
const seedData = require("./seedData");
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

async function getEcosystemStats() {
  if (getBackendType() === "postgres") {
    return postgres.getEcosystemStats();
  }
  return {
    questions: seedData.STARTER_QUESTIONS.length,
    hackathons: seedData.STARTER_HACKATHONS.length,
    startups: seedData.STARTER_STARTUPS.length,
    mentors: seedData.STARTER_MENTORS.length,
    blogs: seedData.STARTER_BLOGS.length,
    members: 0,
  };
}

// Users
async function findUserById(id) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findUserById(id);
  }
  await connectMongo();
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  const user = await User.findById(new mongoose.Types.ObjectId(id));
  return user
    ? {
        id: user._id.valueOf().toString(),
        username: user.username,
        email: user.email,
        password: user.password,
        role: "student",
        college: "",
        country: "",
        grad_year: "",
        skills: "",
        bio: "",
        github_url: "",
        linkedin_url: "",
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
        xp: (user.question_count || 0) * 10 + (user.answer_count || 0) * 15,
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
        role: "student",
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
        xp: (user.question_count || 0) * 10 + (user.answer_count || 0) * 15,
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
        role: "student",
        question_count: user.question_count || 0,
        answer_count: user.answer_count || 0,
        xp: 0,
      }
    : null;
}

async function createUser(payload) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.createUser(payload);
  }
  await connectMongo();
  const user = new User({
    username: payload.username,
    email: payload.email.toLowerCase(),
    password: payload.passwordHash,
  });
  const savedUser = await user.save();
  return {
    id: savedUser._id.valueOf().toString(),
    username: savedUser.username,
    email: savedUser.email,
    role: "student",
    question_count: 0,
    answer_count: 0,
    xp: 10,
  };
}

async function updateUserProfile(id, payload) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.updateUserProfile(id, payload);
  }
  return findUserById(id);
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
    role: "student",
    college: "",
    skills: "",
    question_count: u.question_count || 0,
    answer_count: u.answer_count || 0,
    xp: (u.question_count || 0) * 10 + (u.answer_count || 0) * 15,
  }));
}

// Q&A
async function findQuestionsByCategory(category, viewer = null) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findQuestionsByCategory(category, viewer);
  }
  await connectMongo();
  const questions = await Question.find({ category });
  return questions.map((q) => ({
    id: q._id.valueOf().toString(),
    question: q.question,
    category: q.category,
    owner_id: q.owner ? q.owner.toString() : null,
    author_name: "Community",
    answer_count: 0,
  }));
}

async function findQuestionById(id) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.findQuestionById(id);
  }
  await connectMongo();
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  const q = await Question.findById(new mongoose.Types.ObjectId(id));
  return q
    ? {
        id: q._id.valueOf().toString(),
        question: q.question,
        category: q.category,
        owner_id: q.owner ? q.owner.toString() : null,
        author_name: "Community",
      }
    : null;
}

async function createQuestion({ question, category, ownerId, visibility = "public" }) {
  const backend = requireBackend();
  if (backend === "postgres") {
    return postgres.createQuestion({ question, category, ownerId, visibility });
  }
  await connectMongo();
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const doc = new Question({ question, category, owner: ownerObjectId });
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
      id: item._id.valueOf().toString(),
      ans_txt: item.answer ? item.answer.answer_txt : "",
      author: authorMap.get(authorId) || "Anonymous",
      author_id: authorId,
      author_affiliation: "Global Student Community",
      upvotes: 0,
      comments: [],
      comment_count: 0,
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
    answer: { answer_txt: answerTxt, author: authorObjectId },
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

// Ecosystem modules (Postgres primary with graceful fallback for unconfigured test/preview)
module.exports = {
  getBackendType,
  isConfigured,
  checkHealth,
  getEcosystemStats,
  findUserById,
  findUserByEmail,
  findUserByUsername,
  createUser,
  updateUserProfile,
  listUsers,
  findQuestionsByCategory,
  findQuestionById,
  createQuestion,
  findAnswersByQuestion,
  createAnswer,
  listComments: (...args) =>
    getBackendType() === "postgres" ? postgres.listComments(...args) : [],
  createComment: (...args) => postgres.createComment(...args),
  listHackathons: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listHackathons(...args)
      : seedData.STARTER_HACKATHONS,
  createHackathon: (...args) => postgres.createHackathon(...args),
  listHackathonTeams: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listHackathonTeams(...args)
      : seedData.STARTER_HACKATHON_TEAMS,
  createHackathonTeam: (...args) => postgres.createHackathonTeam(...args),
  createTeamJoinRequest: (...args) => postgres.createTeamJoinRequest(...args),
  listStartups: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listStartups(...args)
      : seedData.STARTER_STARTUPS,
  createStartup: (...args) => postgres.createStartup(...args),
  createStartupApplication: (...args) =>
    postgres.createStartupApplication(...args),
  listProjects: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listProjects(...args)
      : seedData.STARTER_PROJECTS,
  createProject: (...args) => postgres.createProject(...args),
  listMentors: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listMentors(...args)
      : seedData.STARTER_MENTORS,
  findMentorById: (...args) =>
    getBackendType() === "postgres" ? postgres.findMentorById(...args) : null,
  findHackathonTeamById: (...args) =>
    getBackendType() === "postgres"
      ? postgres.findHackathonTeamById(...args)
      : null,
  findStartupById: (...args) =>
    getBackendType() === "postgres" ? postgres.findStartupById(...args) : null,
  findAnswerById: (...args) =>
    getBackendType() === "postgres" ? postgres.findAnswerById(...args) : null,
  getStudentBookedMentorIds: (studentId) =>
    getBackendType() === "postgres" && studentId
      ? postgres.getStudentBookedMentorIds(studentId)
      : [],
  createMentor: (...args) => postgres.createMentor(...args),
  createMentorshipRequest: (...args) => postgres.createMentorshipRequest(...args),
  listBlogs: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listBlogs(...args)
      : seedData.STARTER_BLOGS,
  findBlogById: (id) =>
    getBackendType() === "postgres"
      ? postgres.findBlogById(id)
      : seedData.STARTER_BLOGS.find((b) => b.id === id) || null,
  createBlog: (...args) => postgres.createBlog(...args),
  listInterviewExperiences: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listInterviewExperiences(...args)
      : seedData.STARTER_INTERVIEW_EXPERIENCES,
  createInterviewExperience: (...args) =>
    postgres.createInterviewExperience(...args),
  getRoadmapProgress: (userId) =>
    getBackendType() === "postgres" && userId
      ? postgres.getRoadmapProgress(userId)
      : [],
  toggleRoadmapStep: (...args) => postgres.toggleRoadmapStep(...args),
  toggleUpvote: (...args) => postgres.toggleUpvote(...args),
  toggleBookmark: (...args) => postgres.toggleBookmark(...args),
  getUserDashboardData: (...args) => postgres.getUserDashboardData(...args),
  createContactMessage: (...args) => postgres.createContactMessage(...args),
  listGovJobs: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listGovJobs(...args)
      : seedData.STARTER_GOV_JOBS,
  createGovJob: (...args) => postgres.createGovJob(...args),
  listDomainResources: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listDomainResources(...args)
      : seedData.STARTER_DOMAIN_RESOURCES,
  createDomainResource: (...args) => postgres.createDomainResource(...args),
  listPeers: (...args) =>
    getBackendType() === "postgres" ? postgres.listPeers(...args) : [],
  listChatConversations: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listChatConversations(...args)
      : [],
  getPrivateMessages: (...args) =>
    getBackendType() === "postgres"
      ? postgres.getPrivateMessages(...args)
      : [],
  sendPrivateMessage: (...args) => postgres.sendPrivateMessage(...args),
  listAbroadQueries: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listAbroadQueries(...args)
      : seedData.STARTER_ABROAD_QUERIES,
  findAbroadQueryById: (...args) =>
    getBackendType() === "postgres" ? postgres.findAbroadQueryById(...args) : null,
  createAbroadQuery: (...args) => postgres.createAbroadQuery(...args),
  createAbroadAnswer: (...args) => postgres.createAbroadAnswer(...args),
  listCommunitiesSummary: (userId) =>
    getBackendType() === "postgres"
      ? postgres.listCommunitiesSummary(userId)
      : seedData.DEPARTMENTS_LIST.map((d) => ({ ...d, memberCount: 0, postCount: 0, joined: false })),
  toggleCommunityMembership: (...args) => postgres.toggleCommunityMembership(...args),
  listCommunityPosts: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listCommunityPosts(...args)
      : seedData.STARTER_COMMUNITY_POSTS,
  createCommunityPost: (...args) => postgres.createCommunityPost(...args),
  listEvents: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listEvents(...args)
      : seedData.STARTER_EVENTS,
  createEvent: (...args) => postgres.createEvent(...args),
  toggleEventRsvp: (...args) => postgres.toggleEventRsvp(...args),
  listExamTips: (...args) =>
    getBackendType() === "postgres" ? postgres.listExamTips(...args) : [],
  createExamTip: (...args) => postgres.createExamTip(...args),
  listWellnessCheckins: (userId) =>
    getBackendType() === "postgres" && userId
      ? postgres.listWellnessCheckins(userId)
      : [],
  createWellnessCheckin: (...args) => postgres.createWellnessCheckin(...args),
  listNotifications: (...args) =>
    getBackendType() === "postgres"
      ? postgres.listNotifications(...args)
      : seedData.STARTER_NOTIFICATIONS,
  createNotification: (...args) => postgres.createNotification(...args),
  getCachedAiResponse: (...args) =>
    getBackendType() === "postgres"
      ? postgres.getCachedAiResponse(...args)
      : null,
  setCachedAiResponse: (...args) =>
    getBackendType() === "postgres"
      ? postgres.setCachedAiResponse(...args)
      : false,
  updateUserFocusTrack: (...args) =>
    getBackendType() === "postgres"
      ? postgres.updateUserFocusTrack(...args)
      : null,
  getPracticeProgress: (userId) =>
    getBackendType() === "postgres" && userId
      ? postgres.getPracticeProgress(userId)
      : [],
  upsertPracticeProgress: (...args) => postgres.upsertPracticeProgress(...args),
};
