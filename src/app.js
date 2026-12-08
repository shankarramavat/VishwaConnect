const express = require("express"); //url translation
const path = require("path"); //local path configure
const hbs = require("hbs"); //dynamic html
const bodyParser = require("body-parser"); //client server communication module
const dotenv = require("dotenv");
const store = require("./db/store");

dotenv.config({ path: path.join(__dirname, "../.env.local") });
dotenv.config();

const app = express(); //instance class
const port = process.env.PORT || 3000;
const static_path = path.join(__dirname, "../public"); //local non dynamic files
const templates_path = path.join(__dirname, "../templates/views");
const partials_path = path.join(__dirname, "../templates/partials"); //parts of html

app.set("trust proxy", 1);
app.use(express.json()); //server communication lang
app.use(express.static(static_path));
app.use(bodyParser.urlencoded({ extended: true })); //utf8 encoding

app.set("view engine", "hbs"); //browser engine set to hbs instead of html
app.set("views", templates_path);

hbs.registerPartials(partials_path);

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

const userRouter = require("./routers/user");

app.use(userRouter);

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
