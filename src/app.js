const express = require("express");
const path = require("path");
const hbs = require("hbs");
const bodyParser = require("body-parser");
const dotenv = require("dotenv");
const store = require("./db/store");
const { attachUser } = require("./middleware/auth");
const { LOCATION_TREE, STATES_LIST } = require("./db/locations");
const { STARTER_NOTIFICATIONS } = require("./db/seedData");

dotenv.config({ path: path.join(__dirname, "../.env.local") });
dotenv.config();

const app = express();
const port = process.env.PORT || 3000;
const static_path = path.join(__dirname, "../public");
const templates_path = path.join(__dirname, "../templates/views");
const partials_path = path.join(__dirname, "../templates/partials");

app.set("trust proxy", 1);
app.use(express.json());
app.use(express.static(static_path));
app.use(bodyParser.urlencoded({ extended: true }));

app.set("view engine", "hbs");
app.set("views", templates_path);

hbs.registerPartials(partials_path);
hbs.registerHelper("eq", (a, b) => a === b);
hbs.registerHelper("splitTags", (str) =>
  String(str || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);
hbs.registerHelper("initials", (name) => {
  const parts = String(name || "VC")
    .trim()
    .split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
});
hbs.registerHelper("formatDate", (dt) => {
  if (!dt) return "";
  try {
    return new Date(dt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch (err) {
    return String(dt);
  }
});
hbs.registerHelper("json", (obj) =>
  JSON.stringify(obj || {}).replace(/</g, "\\u003c")
);
hbs.registerHelper("encodeUri", (val) =>
  encodeURIComponent(String(val || "/"))
);

app.get("/health", async (req, res, next) => {
  try {
    const dbStatus = await store.checkHealth();
    res.status(200).json({
      ok: true,
      ...dbStatus,
    });
  } catch (err) {
    next(err);
  }
});

app.use((req, res, next) => {
  res.locals.currentPath = req.originalUrl || req.url || "/";
  res.locals.statesList = STATES_LIST;
  res.locals.locationTree = LOCATION_TREE;
  res.locals.notificationsCount = STARTER_NOTIFICATIONS.length;
  res.locals.geminiEnabled = Boolean(
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
  );
  attachUser(req, res, next).catch(next);
});

const userRouter = require("./routers/user");
const ecosystemRouter = require("./routers/ecosystem");

app.use(userRouter);
app.use(ecosystemRouter);

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status || 500;
  return res.status(status).send(err.message || "Internal Server Error");
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Listening to server on port ${port}`);
  });
}

module.exports = app;
