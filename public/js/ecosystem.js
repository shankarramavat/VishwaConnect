(function () {
  const THEME_KEY = "vc-theme";
  const LOCAL_ROADMAP_KEY = "vc-guest-roadmap";

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.textContent = theme === "light" ? "🌙" : "☀️";
      btn.setAttribute(
        "aria-label",
        theme === "light" ? "Switch to dark theme" : "Switch to light theme"
      );
    }
  }

  function showToast(msg) {
    let toast = document.getElementById("vc-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "vc-toast";
      toast.className = "vc-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 2400);
  }

  document.addEventListener("DOMContentLoaded", function () {
    const currentTheme =
      document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(currentTheme);

    const themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        const next =
          document.documentElement.getAttribute("data-theme") === "light"
            ? "dark"
            : "light";
        localStorage.setItem(THEME_KEY, next);
        applyTheme(next);
      });
    }

    const menuBtn = document.getElementById("nav-toggle");
    const navLinks = document.getElementById("vc-nav-links");
    if (menuBtn && navLinks) {
      menuBtn.addEventListener("click", function () {
        navLinks.classList.toggle("open");
      });
    }

    // Legacy answer toggle on answers.hbs
    const targetDiv = document.getElementById("invisible");
    const ansBtn = document.getElementById("button");
    if (targetDiv && ansBtn) {
      ansBtn.addEventListener("click", function () {
        targetDiv.style.display =
          targetDiv.style.display === "block" ? "none" : "block";
      });
    }

    // Interactive Upvote Buttons
    document.querySelectorAll("[data-upvote-btn]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const itemType = btn.getAttribute("data-item-type");
        const itemId = btn.getAttribute("data-item-id");
        try {
          const res = await fetch("/api/upvotes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemType, itemId }),
          });
          if (res.status === 401) {
            window.location.href = `/login?next=${encodeURIComponent(
              window.location.pathname + window.location.search
            )}`;
            return;
          }
          const data = await res.json();
          if (data.ok) {
            const countEl = btn.querySelector("[data-upvote-count]");
            if (countEl) countEl.textContent = data.upvotes;
            showToast(data.upvoted ? "Upvoted!" : "Upvote removed");
          }
        } catch (err) {
          showToast("Could not update upvote");
        }
      });
    });

    // Interactive Bookmark Buttons
    document.querySelectorAll("[data-bookmark-btn]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const itemType = btn.getAttribute("data-item-type");
        const itemId = btn.getAttribute("data-item-id");
        const title = btn.getAttribute("data-title") || "";
        const url = btn.getAttribute("data-url") || window.location.pathname;
        try {
          const res = await fetch("/api/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemType, itemId, title, url }),
          });
          if (res.status === 401) {
            window.location.href = `/login?next=${encodeURIComponent(
              window.location.pathname + window.location.search
            )}`;
            return;
          }
          const data = await res.json();
          if (data.ok) {
            btn.textContent = data.bookmarked ? "★ Saved" : "☆ Save";
            showToast(
              data.bookmarked ? "Saved to Dashboard" : "Removed from Saved"
            );
          }
        } catch (err) {
          showToast("Could not save bookmark");
        }
      });
    });

    // Roadmap Step Checkboxes
    function recalculateTrackProgress() {
      document.querySelectorAll("[data-track-card]").forEach((card) => {
        const steps = card.querySelectorAll("[data-step-item]");
        if (!steps.length) return;
        const doneCount = card.querySelectorAll("[data-step-item].done").length;
        const pct = Math.round((doneCount / steps.length) * 100);
        const fill = card.querySelector("[data-track-fill]");
        const label = card.querySelector("[data-track-pct]");
        if (fill) fill.style.width = `${pct}%`;
        if (label) label.textContent = `${doneCount}/${steps.length} (${pct}%)`;
      });
    }

    const isAuthed = document.body.getAttribute("data-authed") === "true";
    if (!isAuthed) {
      try {
        const saved = JSON.parse(
          localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]"
        );
        saved.forEach((stepId) => {
          const item = document.querySelector(`[data-step-id="${stepId}"]`);
          if (item) {
            item.classList.add("done");
            const chk = item.querySelector("[data-step-toggle]");
            if (chk) chk.textContent = "✓";
          }
        });
        recalculateTrackProgress();
      } catch (err) {}
    }

    document.querySelectorAll("[data-step-toggle]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const row = btn.closest("[data-step-item]");
        const stepId = row?.getAttribute("data-step-id");
        if (!stepId) return;

        if (!isAuthed) {
          const saved = new Set(
            JSON.parse(localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]")
          );
          if (saved.has(stepId)) {
            saved.delete(stepId);
            row.classList.remove("done");
            btn.textContent = "";
          } else {
            saved.add(stepId);
            row.classList.add("done");
            btn.textContent = "✓";
          }
          localStorage.setItem(LOCAL_ROADMAP_KEY, JSON.stringify([...saved]));
          recalculateTrackProgress();
          showToast("Progress saved locally (sign in to sync across devices)");
          return;
        }

        try {
          const res = await fetch("/api/roadmaps/toggle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stepId }),
          });
          const data = await res.json();
          if (data.ok) {
            row.classList.toggle("done", Boolean(data.completed));
            btn.textContent = data.completed ? "✓" : "";
            recalculateTrackProgress();
            showToast(
              data.completed ? "Milestone completed (+5 XP)" : "Milestone unchecked"
            );
          }
        } catch (err) {
          showToast("Failed to save milestone");
        }
      });
    });
  });
})();
