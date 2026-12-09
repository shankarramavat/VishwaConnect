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

    // Generic checklist / exam prep toggles (abroad.hbs & exams.hbs)
    document.querySelectorAll("[data-roadmap-step]").forEach((el) => {
      const stepId = el.getAttribute("data-roadmap-step");
      if (!stepId) return;

      if (!isAuthed) {
        try {
          const saved = new Set(
            JSON.parse(localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]")
          );
          if (saved.has(stepId)) {
            if (el.tagName === "INPUT") {
              el.checked = true;
              el.closest(".checklist-item, .step-item")?.classList.add("done");
            } else {
              el.textContent = "✓ Tracking Prep";
              el.classList.add("btn-vc-primary");
              el.classList.remove("btn-vc-secondary");
            }
          }
        } catch (err) {}
      }

      const handler = async function () {
        if (!isAuthed) {
          const saved = new Set(
            JSON.parse(localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]")
          );
          const nowDone = el.tagName === "INPUT" ? el.checked : !saved.has(stepId);
          if (nowDone) saved.add(stepId);
          else saved.delete(stepId);
          localStorage.setItem(LOCAL_ROADMAP_KEY, JSON.stringify([...saved]));
          if (el.tagName === "INPUT") {
            el.closest(".checklist-item, .step-item")?.classList.toggle("done", nowDone);
          } else {
            el.textContent = nowDone ? "✓ Tracking Prep" : "☆ Track This Exam";
            el.classList.toggle("btn-vc-primary", nowDone);
            el.classList.toggle("btn-vc-secondary", !nowDone);
          }
          showToast("Saved locally (sign in to sync across devices)");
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
            if (el.tagName === "INPUT") {
              el.checked = Boolean(data.completed);
              el.closest(".checklist-item, .step-item")?.classList.toggle("done", Boolean(data.completed));
            } else {
              el.textContent = data.completed ? "✓ Tracking Prep" : "☆ Track This Exam";
              el.classList.toggle("btn-vc-primary", Boolean(data.completed));
              el.classList.toggle("btn-vc-secondary", !data.completed);
            }
            showToast(data.completed ? "Milestone tracked (+5 XP)" : "Milestone unchecked");
          }
        } catch (err) {
          showToast("Failed to save milestone");
        }
      };

      el.addEventListener(el.tagName === "INPUT" ? "change" : "click", handler);
    });

    // Mental Wellbeing Support Companion Chatbot & 4-4-4-4 Breathing Timer
    const wellnessForm = document.getElementById("wellness-chat-form");
    const wellnessInput = document.getElementById("wellness-input");
    const wellnessMessages = document.getElementById("wellness-messages");
    const breathingBtn = document.getElementById("breathing-btn");
    const breathingStatus = document.getElementById("breathing-status");

    let breathingInterval = null;
    function startBoxBreathing() {
      if (!breathingStatus || !breathingBtn) return;
      if (breathingInterval) {
        clearInterval(breathingInterval);
        breathingInterval = null;
        breathingBtn.textContent = "Start 60s Breathing";
        breathingStatus.textContent = "Paused whenever you're ready.";
        return;
      }
      const phases = [
        "Inhale slowly through your nose…",
        "Hold gently…",
        "Exhale softly through your mouth…",
        "Rest comfortably before the next breath…",
      ];
      let sec = 0;
      breathingBtn.textContent = "Stop Breathing Guide";
      breathingInterval = setInterval(() => {
        if (sec >= 64) {
          clearInterval(breathingInterval);
          breathingInterval = null;
          breathingBtn.textContent = "Start 60s Breathing";
          breathingStatus.textContent = "Great job completing a 1-minute reset. Notice how your shoulders feel.";
          return;
        }
        const phase = phases[Math.floor((sec % 16) / 4)];
        const count = (sec % 4) + 1;
        breathingStatus.textContent = `${phase} (${count}/4)`;
        sec += 1;
      }, 1000);
    }

    if (breathingBtn) {
      breathingBtn.addEventListener("click", startBoxBreathing);
    }

    async function sendWellnessMessage(text) {
      if (!wellnessMessages || !text.trim()) return;
      const userBubble = document.createElement("div");
      userBubble.className = "chat-bubble chat-bubble-user";
      userBubble.textContent = text;
      wellnessMessages.appendChild(userBubble);
      wellnessMessages.scrollTop = wellnessMessages.scrollHeight;

      try {
        const res = await fetch("/api/wellness/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text }),
        });
        const data = await res.json();
        const botBubble = document.createElement("div");
        botBubble.className = `chat-bubble chat-bubble-bot${data.isCrisis ? " chat-bubble-crisis" : ""}`;
        botBubble.textContent = data.reply || "Take one slow breath — I am here to support you.";
        wellnessMessages.appendChild(botBubble);

        if (Array.isArray(data.suggestedActions) && data.suggestedActions.length) {
          const actionsWrap = document.createElement("div");
          actionsWrap.className = "tags-row";
          data.suggestedActions.forEach((act) => {
            if (act.action === "breathe") {
              const b = document.createElement("button");
              b.type = "button";
              b.className = "btn-vc btn-vc-secondary btn-vc-sm";
              b.textContent = act.label;
              b.addEventListener("click", () => {
                if (!breathingInterval) startBoxBreathing();
              });
              actionsWrap.appendChild(b);
            } else if (act.url || act.href) {
              const a = document.createElement("a");
              a.className = "btn-vc btn-vc-secondary btn-vc-sm";
              a.href = act.url || act.href;
              a.textContent = act.label;
              actionsWrap.appendChild(a);
            }
          });
          wellnessMessages.appendChild(actionsWrap);
        }
        wellnessMessages.scrollTop = wellnessMessages.scrollHeight;
      } catch (err) {
        showToast("Could not connect to support assistant right now.");
      }
    }

    if (wellnessForm && wellnessInput) {
      wellnessForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const text = wellnessInput.value.trim();
        if (!text) return;
        wellnessInput.value = "";
        await sendWellnessMessage(text);
      });

      document.querySelectorAll("[data-wellness-chip]").forEach((chip) => {
        chip.addEventListener("click", async function () {
          const text = chip.getAttribute("data-wellness-chip") || "";
          await sendWellnessMessage(text);
        });
      });
    }

    // Gemini Regional Study & Notification Advisor (/notifications)
    const aiForm = document.getElementById("ai-guide-form");
    const aiBox = document.getElementById("ai-response-box");
    const aiText = document.getElementById("ai-response-text");
    const aiModePill = document.getElementById("ai-mode-pill");
    const aiCitations = document.getElementById("ai-citations");
    const aiSubmitBtn = document.getElementById("ai-submit-btn");

    if (aiForm && aiBox && aiText) {
      aiForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const region = document.getElementById("ai-region")?.value || "All India";
        const stream = document.getElementById("ai-stream")?.value || "All Streams";
        const language = document.getElementById("ai-language")?.value || "English";
        const query = document.getElementById("ai-query")?.value?.trim() || "";
        if (!query) return;

        if (aiSubmitBtn) {
          aiSubmitBtn.disabled = true;
          aiSubmitBtn.textContent = "Thinking...";
        }
        try {
          const res = await fetch("/api/ai/study-guide", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ region, stream, language, query }),
          });
          const data = await res.json();
          aiBox.style.display = "block";
          aiText.textContent = data.reply || data.error || "Unable to fetch study advice.";
          if (aiModePill) {
            aiModePill.textContent =
              data.mode === "gemini-live"
                ? "Gemini Live Grounded"
                : data.mode === "gemini-cached"
                ? "Gemini Cached"
                : "Official Catalog Guide";
          }
          if (aiCitations) {
            aiCitations.innerHTML = "";
            (data.citations || []).forEach((c) => {
              if (!c.url) return;
              const a = document.createElement("a");
              a.className = "pill-vc pill-blue";
              a.href = c.url;
              a.target = "_blank";
              a.rel = "noopener";
              a.textContent = `${c.title || "Source"} ↗`;
              aiCitations.appendChild(a);
            });
          }
        } catch (err) {
          showToast("Failed to contact AI advisor right now.");
        } finally {
          if (aiSubmitBtn) {
            aiSubmitBtn.disabled = false;
            aiSubmitBtn.textContent = "Ask Advisor";
          }
        }
      });
    }

    // Practice Arena Self-Tracking & Live Plan Analyzer (/practice)
    const LOCAL_PRACTICE_KEY = "vc-guest-practice";
    const practiceCards = document.querySelectorAll("[data-practice-card]");
    if (practiceCards.length) {
      let initialMap = {};
      const stateScript = document.getElementById("practice-initial-state");
      if (stateScript) {
        try {
          initialMap = JSON.parse(stateScript.textContent || "{}");
        } catch (err) {
          initialMap = {};
        }
      }
      let guestMap = {};
      try {
        guestMap = JSON.parse(localStorage.getItem(LOCAL_PRACTICE_KEY) || "{}");
      } catch (err) {
        guestMap = {};
      }

      const refreshPlanAnalyzer = () => {
        const cards = Array.from(document.querySelectorAll("[data-practice-card]"));
        const total = cards.length;
        let solved = 0;
        let attempted = 0;
        const diffStats = {
          Foundation: { total: 0, solved: 0 },
          Medium: { total: 0, solved: 0 },
          Challenge: { total: 0, solved: 0 },
        };
        const trackMap = {};

        cards.forEach((c) => {
          const st = c.getAttribute("data-status") || "pending";
          const diff = c.getAttribute("data-difficulty") || "Medium";
          const tr = c.getAttribute("data-track") || "";
          if (st === "solved") solved += 1;
          else if (st === "attempted") attempted += 1;

          if (!diffStats[diff]) diffStats[diff] = { total: 0, solved: 0 };
          diffStats[diff].total += 1;
          if (st === "solved") diffStats[diff].solved += 1;

          if (tr) {
            if (!trackMap[tr]) trackMap[tr] = { total: 0, solved: 0 };
            trackMap[tr].total += 1;
            if (st === "solved") trackMap[tr].solved += 1;
          }
        });
        const pending = Math.max(0, total - solved - attempted);
        const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

        const pctEl = document.getElementById("pa-completion-pct");
        const solvedEl = document.getElementById("pa-solved-count");
        const attEl = document.getElementById("pa-attempted-count");
        const pendEl = document.getElementById("pa-pending-count");
        const barEl = document.getElementById("pa-progress-bar");
        const diffEl = document.getElementById("pa-diff-breakdown");
        if (pctEl) pctEl.textContent = `${pct}%`;
        if (solvedEl) solvedEl.textContent = String(solved);
        if (attEl) attEl.textContent = String(attempted);
        if (pendEl) pendEl.textContent = String(pending);
        if (barEl) barEl.style.width = `${pct}%`;
        if (diffEl) {
          diffEl.textContent = `Foundation ${diffStats.Foundation.solved}/${diffStats.Foundation.total} · Medium ${diffStats.Medium.solved}/${diffStats.Medium.total} · Challenge ${diffStats.Challenge.solved}/${diffStats.Challenge.total}`;
        }
        document.querySelectorAll("[data-track-stat]").forEach((row) => {
          const key = row.getAttribute("data-track-stat");
          const stat = trackMap[key];
          const countEl = row.querySelector("[data-track-count]");
          if (stat && countEl) {
            const trPct = stat.total > 0 ? Math.round((stat.solved / stat.total) * 100) : 0;
            countEl.textContent = `${stat.solved}/${stat.total} (${trPct}%)`;
          }
        });
      };

      const applyCardState = (card, status, noteText) => {
        card.setAttribute("data-status", status);
        const badge = card.querySelector("[data-status-badge]");
        if (badge) {
          badge.className = `pill-vc ${
            status === "solved"
              ? "pill-green"
              : status === "attempted"
              ? "pill-amber"
              : ""
          }`;
          badge.textContent =
            status === "solved"
              ? "✓ Solved"
              : status === "attempted"
              ? "⏳ Attempted"
              : "○ Pending";
        }
        card.querySelectorAll("[data-practice-status]").forEach((btn) => {
          const btnStatus = btn.getAttribute("data-practice-status");
          btn.classList.toggle("btn-vc-primary", btnStatus === status);
          btn.classList.toggle("btn-vc-secondary", btnStatus !== status);
        });
        const noteInput = card.querySelector("[data-practice-note]");
        if (noteInput && typeof noteText === "string" && !noteInput.value) {
          noteInput.value = noteText;
        }
      };

      // Hydrate guest progress from localStorage if server had no user progress
      if (Object.keys(initialMap).length === 0) {
        practiceCards.forEach((card) => {
          const id = card.getAttribute("data-problem-id");
          const saved = guestMap[id];
          if (saved && saved.status) {
            applyCardState(card, saved.status, saved.note || "");
          }
        });
        refreshPlanAnalyzer();
      }

      const persistPracticeState = async (card, problemId, status, note) => {
        applyCardState(card, status, note);
        refreshPlanAnalyzer();

        const isAuthed = document.body.getAttribute("data-authed") === "true";
        if (!isAuthed) {
          guestMap[problemId] = { status, note };
          localStorage.setItem(LOCAL_PRACTICE_KEY, JSON.stringify(guestMap));
          showToast("Saved locally (Sign in to sync +10 XP & Analytics)");
          return;
        }

        try {
          const res = await fetch("/api/practice/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ problemId, status, note }),
          });
          if (res.status === 401) {
            guestMap[problemId] = { status, note };
            localStorage.setItem(LOCAL_PRACTICE_KEY, JSON.stringify(guestMap));
            showToast("Saved locally (Sign in to sync +10 XP & Analytics)");
            return;
          }
          const data = await res.json();
          if (data.ok) {
            showToast(
              data.newlySolved
                ? "Drill solved! +10 XP earned"
                : `Marked as ${status}`
            );
          }
        } catch (err) {
          guestMap[problemId] = { status, note };
          localStorage.setItem(LOCAL_PRACTICE_KEY, JSON.stringify(guestMap));
          showToast("Saved in browser offline storage");
        }
      };

      practiceCards.forEach((card) => {
        const problemId = card.getAttribute("data-problem-id");
        const noteInput = card.querySelector("[data-practice-note]");
        const form = card.querySelector("[data-practice-form]");

        card.querySelectorAll("[data-practice-status]").forEach((btn) => {
          btn.addEventListener("click", function () {
            const nextStatus = btn.getAttribute("data-practice-status") || "attempted";
            const note = noteInput ? noteInput.value.trim() : "";
            persistPracticeState(card, problemId, nextStatus, note);
          });
        });

        if (form) {
          form.addEventListener("submit", function (e) {
            e.preventDefault();
            const currentStatus = card.getAttribute("data-status") || "attempted";
            const nextStatus = currentStatus === "pending" ? "attempted" : currentStatus;
            const note = noteInput ? noteInput.value.trim() : "";
            persistPracticeState(card, problemId, nextStatus, note);
          });
        }
      });
    }
  });
})();
