const jwt = require("../functions/jwt");
const store = require("../db/store");
const { FOCUS_TRACKS } = require("../db/seedData");

const AUTH_COOKIE_NAME = "vc_token";
const FOCUS_COOKIE_NAME = "vc_focus";

function getJwtSecret() {
  return process.env.JWT_SECRET || "Mylittlesecret";
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return cookies;
  }
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch (err) {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });
}

function setFocusCookie(res, focusKey) {
  const valid = FOCUS_TRACKS.some((f) => f.key === focusKey) ? focusKey : "all";
  res.cookie(FOCUS_COOKIE_NAME, valid, {
    httpOnly: false,
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function signUserToken(userId) {
  return jwt.sign({ _id: userId }, getJwtSecret(), {
    expiresInSeconds: 7 * 24 * 60 * 60,
  });
}

async function attachUser(req, res, next) {
  req.cookies = parseCookies(req.headers.cookie);
  res.locals.currentUser = null;
  req.user = null;

  const token = req.cookies[AUTH_COOKIE_NAME] || req.header("auth-token");
  if (token) {
    try {
      const claims = jwt.verify(token, getJwtSecret());
      if (claims && claims._id) {
        const user = await store.findUserById(String(claims._id));
        if (user) {
          const safeUser = {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role || "student",
            college: user.college || "",
            country: user.country || "",
            state: user.state || "",
            city: user.city || "",
            grad_year: user.grad_year || "",
            skills: user.skills || "",
            bio: user.bio || "",
            github_url: user.github_url || "",
            linkedin_url: user.linkedin_url || "",
            target_domain: user.target_domain || "",
            profile_visibility: user.profile_visibility || "public",
            study_abroad_country: user.study_abroad_country || "",
            focus_track: user.focus_track || "all",
            question_count: user.question_count || 0,
            answer_count: user.answer_count || 0,
            xp: user.xp || 0,
          };
          req.user = safeUser;
          res.locals.currentUser = safeUser;
        }
      }
    } catch (err) {
      // Ignore expired or invalid cookie so anonymous browsing still works
    }
  }

  const rawFocus = req.cookies[FOCUS_COOKIE_NAME] || req.user?.focus_track || "all";
  const focusMeta = FOCUS_TRACKS.find((f) => f.key === rawFocus) || FOCUS_TRACKS[0];
  req.focusTrack = focusMeta.key;
  res.locals.activeFocus = focusMeta.key;
  res.locals.activeFocusMeta = focusMeta;
  res.locals.isFocusModeActive = focusMeta.key !== "all";
  res.locals.focusTracks = FOCUS_TRACKS;

  return next();
}

function requireAuth(req, res, next) {
  if (req.user) {
    return next();
  }
  if (req.path.startsWith("/api/") || req.xhr) {
    return res.status(401).json({ ok: false, error: "Authentication required" });
  }
  return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl || "/")}`);
}

module.exports = {
  AUTH_COOKIE_NAME,
  FOCUS_COOKIE_NAME,
  getJwtSecret,
  parseCookies,
  setAuthCookie,
  clearAuthCookie,
  setFocusCookie,
  signUserToken,
  attachUser,
  requireAuth,
};
