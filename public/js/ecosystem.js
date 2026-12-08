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

    // Private 1-on-1 Chat (AJAX send + 4s live polling)
    const chatBox = document.querySelector("[data-chat-box]");
    const chatForm = document.getElementById("chat-form");
    const chatInput = document.getElementById("chat-input");
    if (chatBox) {
      const peerId = chatBox.getAttribute("data-peer-id");
      chatBox.scrollTop = chatBox.scrollHeight;

      function renderMessages(messages) {
        if (!messages.length) return;
        chatBox.innerHTML = "";
        messages.forEach((m) => {
          const wrap = document.createElement("div");
          wrap.className = "comment-box";
          wrap.style.maxWidth = "78%";
          if (m.isSelf) {
            wrap.style.alignSelf = "flex-end";
            wrap.style.background = "var(--accent-soft)";
            wrap.style.borderColor = "color-mix(in srgb, var(--accent) 40%, var(--border))";
          } else {
            wrap.style.alignSelf = "flex-start";
          }
          const who = document.createElement("div");
          who.style.fontSize = "0.76rem";
          who.style.color = "var(--muted)";
          who.style.marginBottom = "2px";
          const strong = document.createElement("strong");
          strong.textContent = m.isSelf ? "You" : m.sender_name || "Peer";
          who.appendChild(strong);
          const body = document.createElement("div");
          body.textContent = m.body;
          wrap.appendChild(who);
          wrap.appendChild(body);
          chatBox.appendChild(wrap);
        });
        chatBox.scrollTop = chatBox.scrollHeight;
      }

      if (chatForm && chatInput && peerId) {
        chatForm.addEventListener("submit", async function (e) {
          e.preventDefault();
          const text = chatInput.value.trim();
          if (!text) return;
          chatInput.value = "";
          try {
            const res = await fetch(`/api/chat/${encodeURIComponent(peerId)}/messages`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message: text }),
            });
            if (res.ok) {
              const refresh = await fetch(`/api/chat/${encodeURIComponent(peerId)}/messages`);
              const data = await refresh.json();
              if (data.ok) renderMessages(data.messages);
            }
          } catch (err) {
            showToast("Message could not be sent");
          }
        });

        setInterval(async function () {
          if (document.hidden) return;
          try {
            const res = await fetch(`/api/chat/${encodeURIComponent(peerId)}/messages`);
            const data = await res.json();
            if (data.ok && Array.isArray(data.messages)) {
              renderMessages(data.messages);
            }
          } catch (err) {}
        }, 4000);
      }
    }

    // Cascading State -> City/District selector
    const locations = window.VC_LOCATIONS || {};
    document.querySelectorAll("[data-state-select]").forEach((stateEl) => {
      const group = stateEl.getAttribute("data-state-select");
      const cityEl = document.querySelector(`[data-city-select="${group}"]`);
      if (!cityEl) return;

      const placeholder =
        cityEl.getAttribute("data-city-placeholder") || "Select City / District";

      function populateCities(selectedCity) {
        const stateVal = stateEl.value;
        const cities = locations[stateVal] || [];
        cityEl.innerHTML = "";

        const emptyOpt = document.createElement("option");
        emptyOpt.value = "";
        emptyOpt.textContent = placeholder;
        cityEl.appendChild(emptyOpt);

        cities.forEach((c) => {
          const opt = document.createElement("option");
          opt.value = c;
          opt.textContent = c;
          if (selectedCity && selectedCity.toLowerCase() === c.toLowerCase()) {
            opt.selected = true;
          }
          cityEl.appendChild(opt);
        });

        if (
          selectedCity &&
          !cities.some((c) => c.toLowerCase() === selectedCity.toLowerCase())
        ) {
          const customOpt = document.createElement("option");
          customOpt.value = selectedCity;
          customOpt.textContent = selectedCity;
          customOpt.selected = true;
          cityEl.appendChild(customOpt);
        }
      }

      const initialCity = cityEl.getAttribute("data-selected-city") || "";
      populateCities(initialCity);
      stateEl.addEventListener("change", function () {
        populateCities("");
      });
    });

    // Navbar dropdown toggles (click support for keyboard + touch + desktop)
    const dropdownItems = Array.from(document.querySelectorAll(".vc-nav-item"));
    function closeAllDropdowns(exceptItem) {
      dropdownItems.forEach((item) => {
        if (item !== exceptItem) {
          item.classList.remove("open");
          const btn = item.querySelector("[data-dropdown-toggle]");
          if (btn) btn.setAttribute("aria-expanded", "false");
        }
      });
    }

    dropdownItems.forEach((item) => {
      const btn = item.querySelector("[data-dropdown-toggle]");
      if (!btn) return;
      btn.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        const willOpen = !item.classList.contains("open");
        closeAllDropdowns(item);
        item.classList.toggle("open", willOpen);
        btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });
    });

    document.addEventListener("click", function (event) {
      if (!event.target.closest(".vc-nav-item")) {
        closeAllDropdowns(null);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeAllDropdowns(null);
      }
    });

    // Click-to-play embedded YouTube video previews
    document.addEventListener("click", function (event) {
      const trigger = event.target.closest("[data-video-embed]");
      if (!trigger) return;
      const videoId = String(trigger.getAttribute("data-video-embed") || "").trim();
      const title = trigger.getAttribute("data-video-title") || "Course video";
      if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return;

      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
      iframe.title = title;
      iframe.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.loading = "lazy";
      trigger.replaceWith(iframe);
    });
  });
})();
