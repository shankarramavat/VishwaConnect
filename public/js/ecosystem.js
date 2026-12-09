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

      const subjCard = document.querySelector("[data-prep-subject-progress]");
      if (subjCard) {
        const subjItems = document.querySelectorAll("[data-prep-topic-item]");
        const done = document.querySelectorAll("[data-prep-topic-item].done").length;
        const total = subjItems.length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const doneEl = document.getElementById("subj-done-count");
        const pctEl = document.getElementById("subj-pct");
        const barEl = document.getElementById("subj-progress-bar");
        if (doneEl) doneEl.textContent = String(done);
        if (pctEl) pctEl.textContent = String(pct);
        if (barEl) barEl.style.width = `${pct}%`;
      }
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

      const chatErr = document.getElementById("chat-error-banner");
      const peerSearch = document.getElementById("chat-peer-search");
      if (peerSearch) {
        peerSearch.addEventListener("input", function () {
          const q = peerSearch.value.trim().toLowerCase();
          document.querySelectorAll("[data-chat-peer]").forEach((row) => {
            const hay = (row.getAttribute("data-peer-label") || row.textContent || "").toLowerCase();
            row.style.display = !q || hay.includes(q) ? "flex" : "none";
          });
        });
      }

      if (chatForm && chatInput && peerId) {
        chatForm.addEventListener("submit", async function (e) {
          e.preventDefault();
          const text = chatInput.value.trim();
          if (!text) return;
          if (chatErr) chatErr.style.display = "none";
          const sendBtn = chatForm.querySelector("button[type='submit']");
          if (sendBtn) sendBtn.disabled = true;

          try {
            const res = await fetch(`/api/chat/${encodeURIComponent(peerId)}/messages`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message: text }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.ok) {
              chatInput.value = "";
              const refresh = await fetch(`/api/chat/${encodeURIComponent(peerId)}/messages`);
              const refData = await refresh.json().catch(() => ({}));
              if (refData.ok && Array.isArray(refData.messages)) {
                renderMessages(refData.messages);
              }
            } else {
              const errMsg = data.error || "Please sign in or select a valid peer to send messages.";
              if (chatErr) {
                chatErr.textContent = errMsg;
                chatErr.style.display = "block";
              }
              showToast(errMsg);
            }
          } catch (err) {
            if (chatErr) {
              chatErr.textContent = "Network error sending message. Please retry.";
              chatErr.style.display = "block";
            }
            showToast("Message could not be sent");
          } finally {
            if (sendBtn) sendBtn.disabled = false;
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

    // Auto-submit directory filter selects (skipping state dropdowns so City cascades cleanly first)
    document.querySelectorAll(".filter-bar > select.select-vc").forEach((sel) => {
      if (sel.hasAttribute("data-state-select")) return;
      sel.addEventListener("change", function () {
        const form = sel.closest("form");
        if (form) form.submit();
      });
    });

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

    const wellnessHistory = [];
    async function sendWellnessMessage(text) {
      if (!wellnessMessages || !text.trim()) return;
      const userBubble = document.createElement("div");
      userBubble.className = "chat-bubble chat-bubble-user";
      userBubble.textContent = text;
      wellnessMessages.appendChild(userBubble);
      wellnessHistory.push({ role: "user", content: text });

      const typingBubble = document.createElement("div");
      typingBubble.className = "chat-bubble chat-bubble-bot";
      typingBubble.textContent = "Campus Mind is reflecting with you...";
      wellnessMessages.appendChild(typingBubble);
      wellnessMessages.scrollTop = wellnessMessages.scrollHeight;

      try {
        const res = await fetch("/api/wellness/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, history: wellnessHistory.slice(-6) }),
        });
        const data = await res.json().catch(() => ({}));
        typingBubble.remove();
        const botBubble = document.createElement("div");
        botBubble.className = `chat-bubble chat-bubble-bot${data.isCrisis ? " chat-bubble-crisis" : ""}`;
        const replyText = data.reply || "Take one slow breath — I am here to support you.";
        botBubble.textContent = replyText;
        wellnessMessages.appendChild(botBubble);
        wellnessHistory.push({ role: "assistant", content: replyText });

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
        typingBubble.remove();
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
                ? "Gemini Live + RAG"
                : data.mode === "gemini-cached"
                ? "Gemini Cached + RAG"
                : "BM25 RAG Official Guide";
          }
          if (aiCitations) {
            aiCitations.innerHTML = "";
            (data.citations || []).forEach((c) => {
              if (!c.url) return;
              const a = document.createElement("a");
              a.className = "pill-vc pill-blue";
              a.href = c.url;
              if (/^https?:\/\//i.test(c.url)) {
                a.target = "_blank";
                a.rel = "noopener";
              }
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

    // PrepKit Hub Guest Card Hydration (/prep)
    const LOCAL_RECENT_KEY = "vc-recent-links";
    const prepHubCards = document.querySelectorAll("[data-prep-hub-card]");
    if (prepHubCards.length && !isAuthed) {
      try {
        const saved = new Set(
          JSON.parse(localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]")
        );
        prepHubCards.forEach((card) => {
          const ids = JSON.parse(
            card.getAttribute("data-prep-topic-ids") || "[]"
          );
          const total = ids.length;
          const done = ids.filter((id) => saved.has(id)).length;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
          const countEl = card.querySelector("[data-prep-card-count]");
          const barEl = card.querySelector("[data-prep-card-bar]");
          const pctEl = card.querySelector("[data-prep-card-pct]");
          if (countEl) {
            const notesPart = (countEl.textContent || "").split("·")[1] || "";
            countEl.textContent = `${done}/${total} TOPICS · ${notesPart.trim()}`;
          }
          if (barEl) barEl.style.width = `${pct}%`;
          if (pctEl) pctEl.textContent = `${pct}% Complete`;
        });
      } catch (err) {}
    }

    // PrepKit 3-Tab Subject Workspace & Expand All (/prep/:slug)
    const prepTabBtns = document.querySelectorAll("[data-prep-tab]");
    const prepPanels = document.querySelectorAll("[data-prep-panel]");
    if (prepTabBtns.length && prepPanels.length) {
      prepTabBtns.forEach((btn) => {
        btn.addEventListener("click", function () {
          const target = btn.getAttribute("data-prep-tab");
          prepTabBtns.forEach((b) => {
            const active = b.getAttribute("data-prep-tab") === target;
            b.classList.toggle("btn-vc-primary", active);
            b.classList.toggle("btn-vc-secondary", !active);
            b.setAttribute("aria-selected", String(active));
          });
          prepPanels.forEach((panel) => {
            const show = panel.getAttribute("data-prep-panel") === target;
            panel.hidden = !show;
          });
        });
      });

      const expandNotesBtn = document.getElementById("prep-expand-notes-btn");
      if (expandNotesBtn) {
        let allExpanded = false;
        expandNotesBtn.addEventListener("click", function () {
          allExpanded = !allExpanded;
          document.querySelectorAll("[data-prep-note-item]").forEach((det) => {
            det.open = allExpanded;
          });
          expandNotesBtn.textContent = allExpanded ? "Collapse All" : "Expand All";
        });
      }
    }

    // Track Recently Opened Resource Links locally
    document.querySelectorAll("[data-recent-track]").forEach((link) => {
      link.addEventListener("click", function () {
        try {
          const item = {
            title: link.getAttribute("data-recent-title") || link.textContent.trim(),
            category: link.getAttribute("data-recent-category") || "Study",
            url: link.getAttribute("href"),
            at: new Date().toLocaleDateString(),
          };
          const prev = JSON.parse(localStorage.getItem(LOCAL_RECENT_KEY) || "[]");
          const deduped = [item, ...prev.filter((r) => r.url !== item.url)].slice(0, 20);
          localStorage.setItem(LOCAL_RECENT_KEY, JSON.stringify(deduped));
        } catch (err) {}
      });
    });

    // Prep Tools Tabs, Calculators, Recently Opened & JSON Backup (/tools)
    const toolTabs = document.querySelectorAll("[data-tool-tab]");
    const toolPanels = document.querySelectorAll("[data-tool-panel]");
    if (toolTabs.length && toolPanels.length) {
      toolTabs.forEach((btn) => {
        btn.addEventListener("click", function () {
          const target = btn.getAttribute("data-tool-tab");
          toolTabs.forEach((b) => {
            const active = b.getAttribute("data-tool-tab") === target;
            b.classList.toggle("btn-vc-primary", active);
            b.classList.toggle("btn-vc-secondary", !active);
          });
          toolPanels.forEach((panel) => {
            panel.hidden = panel.getAttribute("data-tool-panel") !== target;
          });
        });
      });

      const plannerForm = document.getElementById("vc-planner-form");
      const plannerOut = document.getElementById("vc-planner-output");
      const renderStudyPlan = () => {
        if (!plannerOut) return;
        const weeks = Math.max(4, Math.min(52, Number(document.getElementById("pl-weeks")?.value || 12)));
        const hours = Math.max(1, Math.min(12, Number(document.getElementById("pl-hours")?.value || 3)));
        const track = document.getElementById("pl-track")?.value || "Study Plan";
        const level = document.getElementById("pl-level")?.value || "Intermediate";
        const totalHrs = Math.round(weeks * 7 * hours);
        const p1 = Math.max(1, Math.round(weeks * 0.45));
        const p2 = Math.max(1, Math.round(weeks * 0.35));
        const p3 = Math.max(1, weeks - p1 - p2);
        const ratios =
          level === "Foundation"
            ? [0.6, 0.25, 0.15]
            : level === "Mock Sprint"
            ? [0.2, 0.45, 0.35]
            : [0.4, 0.4, 0.2];
        const blocks = [
          {
            badge: `Weeks 1–${p1}`,
            title: `${track} Concepts & Syllabus`,
            hrs: `${(hours * ratios[0]).toFixed(1)} hrs/day · ${(totalHrs * ratios[0]).toFixed(0)} total hrs`,
          },
          {
            badge: `Weeks ${p1 + 1}–${p1 + p2}`,
            title: "Active Recall & Problem Drills",
            hrs: `${(hours * ratios[1]).toFixed(1)} hrs/day · ${(totalHrs * ratios[1]).toFixed(0)} total hrs`,
          },
          {
            badge: `Weeks ${p1 + p2 + 1}–${weeks}`,
            title: "Timed Mocks, Quick Notes & Audit",
            hrs: `${(hours * ratios[2]).toFixed(1)} hrs/day · ${(totalHrs * ratios[2]).toFixed(0)} total hrs`,
          },
        ];
        plannerOut.innerHTML = blocks
          .map(
            (b) => `
          <div class="comment-box">
            <span class="pill-vc pill-blue" style="margin-bottom: 6px;">${b.badge}</span>
            <div style="font-weight: 700; margin-bottom: 4px;">${b.title}</div>
            <div style="font-size: 0.85rem; color: var(--muted);">${b.hrs}</div>
          </div>`
          )
          .join("");
      };
      if (plannerForm) {
        plannerForm.addEventListener("submit", function (e) {
          e.preventDefault();
          renderStudyPlan();
          showToast("Study schedule updated!");
        });
        renderStudyPlan();
      }

      const offerForm = document.getElementById("vc-offer-form");
      const offerOut = document.getElementById("vc-offer-output");
      const renderOffers = () => {
        if (!offerOut) return;
        const cur = document.getElementById("off-currency")?.value || "₹";
        const fmt = (n) => `${cur}${Number(n || 0).toLocaleString("en-IN")}`;
        const aName = document.getElementById("off-a-name")?.value || "Option A";
        const aBase = Number(document.getElementById("off-a-base")?.value || 0);
        const aBonus = Number(document.getElementById("off-a-bonus")?.value || 0);
        const aVar = Number(document.getElementById("off-a-var")?.value || 0);
        const bName = document.getElementById("off-b-name")?.value || "Option B";
        const bBase = Number(document.getElementById("off-b-base")?.value || 0);
        const bBonus = Number(document.getElementById("off-b-bonus")?.value || 0);
        const bVar = Number(document.getElementById("off-b-var")?.value || 0);
        const aYr1 = aBase + aBonus + aVar;
        const bYr1 = bBase + bBonus + bVar;
        const aRec = aBase + aVar;
        const bRec = bBase + bVar;
        offerOut.innerHTML = [
          { name: aName, yr1: aYr1, rec: aRec, win: aYr1 >= bYr1 },
          { name: bName, yr1: bYr1, rec: bRec, win: bYr1 > aYr1 },
        ]
          .map(
            (o) => `
          <div class="comment-box">
            <div class="meta-row" style="margin-bottom: 6px;">
              <strong>${o.name}</strong>
              <span class="pill-vc ${o.win ? "pill-green" : "pill-blue"}">${o.win ? "Higher 1st-Yr Cash" : "Compare Option"}</span>
            </div>
            <div>Year 1 Total Cash: <strong>${fmt(o.yr1)}</strong></div>
            <div style="color: var(--muted); font-size: 0.86rem;">Recurring Annual (Base + Var): ${fmt(o.rec)}</div>
          </div>`
          )
          .join("");
      };
      if (offerForm) {
        offerForm.addEventListener("submit", function (e) {
          e.preventDefault();
          renderOffers();
        });
        renderOffers();
      }

      const ctcForm = document.getElementById("vc-ctc-form");
      const ctcOut = document.getElementById("vc-ctc-output");
      const renderCtc = () => {
        if (!ctcOut) return;
        const ctc = Math.max(0, Number(document.getElementById("ctc-annual")?.value || 0));
        const varPct = Math.max(0, Math.min(50, Number(document.getElementById("ctc-var-pct")?.value || 0)));
        const pfMode = document.getElementById("ctc-pf-mode")?.value || "capped";
        const fixed = ctc * (1 - varPct / 100);
        const basic = fixed * 0.4;
        const empPf = pfMode === "capped" ? 21600 : Math.round(basic * 0.12);
        const taxable = Math.max(0, fixed - 75000);
        let tax = 0;
        if (taxable > 1200000) {
          const slabs = [
            [400000, 0],
            [400000, 0.05],
            [400000, 0.1],
            [400000, 0.15],
            [400000, 0.2],
            [400000, 0.25],
          ];
          let rem = taxable;
          for (const [cap, rate] of slabs) {
            const slice = Math.min(rem, cap);
            tax += slice * rate;
            rem -= slice;
            if (rem <= 0) break;
          }
          if (rem > 0) tax += rem * 0.3;
          tax = Math.round(tax * 1.04);
        }
        const annualInHand = Math.max(0, Math.round(fixed - empPf * 2 - tax));
        const monthlyInHand = Math.round(annualInHand / 12);
        ctcOut.innerHTML = `
          <div class="stat-tile"><div class="stat-num">₹${monthlyInHand.toLocaleString("en-IN")}</div><div class="stat-label">Est. Monthly In-Hand</div></div>
          <div class="stat-tile"><div class="stat-num">₹${annualInHand.toLocaleString("en-IN")}</div><div class="stat-label">Annual Fixed Net</div></div>
          <div class="stat-tile"><div class="stat-num">₹${Math.round(tax).toLocaleString("en-IN")}</div><div class="stat-label">Annual Income Tax</div></div>
          <div class="stat-tile"><div class="stat-num">₹${Math.round(empPf * 2).toLocaleString("en-IN")}</div><div class="stat-label">Employer + Emp EPF/yr</div></div>
        `;
      };
      if (ctcForm) {
        ctcForm.addEventListener("submit", function (e) {
          e.preventDefault();
          renderCtc();
        });
        renderCtc();
      }
    }

    // Recent Links & Export/Import Backup (/tools)
    const recentList = document.getElementById("vc-recent-list");
    const renderRecent = () => {
      if (!recentList) return;
      try {
        const items = JSON.parse(localStorage.getItem(LOCAL_RECENT_KEY) || "[]");
        if (!items.length) {
          recentList.innerHTML = `<div class="vc-mono-meta" style="color: var(--muted);">Open any resource inside /prep notebooks to track your recent study trail locally.</div>`;
          return;
        }
        recentList.innerHTML = items
          .map(
            (r) => `
          <a href="${r.url}" target="_blank" rel="noopener" class="practice-track-row">
            <span><strong>${r.title}</strong> · ${r.category}</span>
            <span class="vc-mono-meta">${r.at} ↗</span>
          </a>`
          )
          .join("");
      } catch (err) {}
    };
    renderRecent();

    const clearRecentBtn = document.getElementById("vc-clear-recent-btn");
    if (clearRecentBtn) {
      clearRecentBtn.addEventListener("click", function () {
        localStorage.removeItem(LOCAL_RECENT_KEY);
        renderRecent();
        showToast("Cleared recent study history");
      });
    }

    const exportBtn = document.getElementById("vc-export-backup-btn");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        const payload = {
          roadmap: JSON.parse(localStorage.getItem(LOCAL_ROADMAP_KEY) || "[]"),
          practice: JSON.parse(localStorage.getItem(LOCAL_PRACTICE_KEY) || "{}"),
          recent: JSON.parse(localStorage.getItem(LOCAL_RECENT_KEY) || "[]"),
          exportedAt: new Date().toISOString(),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "vishwaconnect-prep-backup.json";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("Exported prep progress backup");
      });
    }

    const importInput = document.getElementById("vc-import-backup-input");
    if (importInput) {
      importInput.addEventListener("change", function () {
        const file = importInput.files && importInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || "{}"));
            if (Array.isArray(parsed.roadmap)) {
              localStorage.setItem(LOCAL_ROADMAP_KEY, JSON.stringify(parsed.roadmap));
            }
            if (parsed.practice && typeof parsed.practice === "object") {
              localStorage.setItem(LOCAL_PRACTICE_KEY, JSON.stringify(parsed.practice));
            }
            if (Array.isArray(parsed.recent)) {
              localStorage.setItem(LOCAL_RECENT_KEY, JSON.stringify(parsed.recent));
            }
            renderRecent();
            showToast("Backup restored cleanly!");
          } catch (err) {
            showToast("Invalid JSON backup file");
          }
        };
        reader.readAsText(file);
      });
    }

    // Global Quick Search Command Modal (Ctrl+K / Cmd+K)
    const cmdModal = document.getElementById("vc-cmd-modal");
    const cmdOpen = document.getElementById("vc-search-open");
    const cmdClose = document.getElementById("vc-cmd-close");
    const cmdInput = document.getElementById("vc-cmd-input");
    const cmdResults = document.getElementById("vc-cmd-results");
    let cachedSearchItems = null;

    const renderCmdResults = (query) => {
      if (!cmdResults || !cachedSearchItems) return;
      const q = String(query || "").trim().toLowerCase();
      const hits = cachedSearchItems
        .filter((item) =>
          !q || `${item.type} ${item.title} ${item.sub}`.toLowerCase().includes(q)
        )
        .slice(0, 14);
      if (!hits.length) {
        cmdResults.innerHTML = `<div class="vc-mono-meta" style="padding: 10px;">No matching topics, exams, or notebooks found.</div>`;
        return;
      }
      cmdResults.innerHTML = hits
        .map(
          (item) => `
        <a href="${item.url}" class="vc-cmd-item">
          <div>
            <div style="font-weight: 600; font-size: 0.9rem;">${item.title}</div>
            <div class="vc-mono-meta">${item.sub}</div>
          </div>
          <span class="pill-vc pill-blue">${item.type}</span>
        </a>`
        )
        .join("");
    };

    const openCmdPalette = async () => {
      if (!cmdModal) return;
      cmdModal.hidden = false;
      if (cmdInput) {
        cmdInput.value = "";
        cmdInput.focus();
      }
      if (!cachedSearchItems) {
        try {
          const res = await fetch("/api/search-index");
          const data = await res.json();
          cachedSearchItems = data.items || [];
        } catch (err) {
          cachedSearchItems = [];
        }
      }
      renderCmdResults("");
    };

    const closeCmdPalette = () => {
      if (cmdModal) cmdModal.hidden = true;
    };

    if (cmdOpen) cmdOpen.addEventListener("click", openCmdPalette);
    if (cmdClose) cmdClose.addEventListener("click", closeCmdPalette);
    if (cmdModal) {
      cmdModal.addEventListener("click", function (e) {
        if (e.target === cmdModal) closeCmdPalette();
      });
    }
    if (cmdInput) {
      cmdInput.addEventListener("input", function () {
        renderCmdResults(cmdInput.value);
      });
    }
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (cmdModal && !cmdModal.hidden) closeCmdPalette();
        else openCmdPalette();
      } else if (e.key === "Escape" && cmdModal && !cmdModal.hidden) {
        closeCmdPalette();
      }
    });

    // Multi-Turn VishwaAI Study Copilot (/ai-tutor + Sitewide Floating Chat Widget)
    const SESSION_AI_KEY = "vc-ai-tutor-history";
    let aiCopilotHistory = [];
    try {
      aiCopilotHistory = JSON.parse(sessionStorage.getItem(SESSION_AI_KEY) || "[]");
    } catch (err) {
      aiCopilotHistory = [];
    }

    function appendAiTurnUI(container, turn) {
      if (!container) return;
      const bubble = document.createElement("div");
      bubble.className = `chat-bubble ${turn.role === "user" ? "chat-bubble-user" : "chat-bubble-bot"}`;
      bubble.textContent = turn.content || "";
      container.appendChild(bubble);

      if (turn.role === "assistant" && Array.isArray(turn.citations) && turn.citations.length) {
        const citeRow = document.createElement("div");
        citeRow.className = "tags-row";
        turn.citations.slice(0, 4).forEach((c) => {
          if (!c.url) return;
          const a = document.createElement("a");
          a.className = "pill-vc pill-blue";
          a.href = c.url;
          if (/^https?:\/\//i.test(c.url)) {
            a.target = "_blank";
            a.rel = "noopener";
          }
          a.textContent = `${c.badge ? `[${c.badge}] ` : ""}${c.title || "Resource"} →`;
          citeRow.appendChild(a);
        });
        container.appendChild(citeRow);
      }
      container.scrollTop = container.scrollHeight;
    }

    async function sendAiCopilotTurn({ query, stream, container, submitBtn }) {
      const clean = String(query || "").trim();
      if (!clean || !container) return;

      const userTurn = { role: "user", content: clean };
      aiCopilotHistory.push(userTurn);
      appendAiTurnUI(container, userTurn);

      const typingEl = document.createElement("div");
      typingEl.className = "chat-bubble chat-bubble-bot";
      typingEl.textContent = "Searching notebooks, courses & practice drills...";
      container.appendChild(typingEl);
      container.scrollTop = container.scrollHeight;

      if (submitBtn) submitBtn.disabled = true;

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: clean,
            stream: stream || "All Streams",
            history: aiCopilotHistory.slice(-6),
          }),
        });
        const data = await res.json().catch(() => ({}));
        typingEl.remove();

        const botTurn = {
          role: "assistant",
          content: data.reply || data.error || "Please try phrasing your study question cleanly.",
          citations: data.citations || [],
        };
        aiCopilotHistory.push(botTurn);
        sessionStorage.setItem(SESSION_AI_KEY, JSON.stringify(aiCopilotHistory.slice(-16)));
        appendAiTurnUI(container, botTurn);
      } catch (err) {
        typingEl.remove();
        appendAiTurnUI(container, {
          role: "assistant",
          content: "Could not reach VishwaAI Copilot right now. Try refreshing or opening /prep.",
          citations: [{ title: "Study Notebooks", url: "/prep", badge: "PrepKit" }],
        });
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    }

    // Full-page /ai-tutor bindings
    const tutorForm = document.getElementById("ai-tutor-form");
    const tutorMessages = document.getElementById("ai-tutor-messages");
    const tutorInput = document.getElementById("ai-tutor-input");
    const tutorStream = document.getElementById("ai-tutor-stream");
    const tutorSend = document.getElementById("ai-tutor-send");
    const tutorClear = document.getElementById("ai-tutor-clear");

    if (tutorMessages && aiCopilotHistory.length) {
      aiCopilotHistory.forEach((turn) => appendAiTurnUI(tutorMessages, turn));
    }

    if (tutorForm && tutorInput && tutorMessages) {
      tutorForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const q = tutorInput.value.trim();
        if (!q) return;
        tutorInput.value = "";
        await sendAiCopilotTurn({
          query: q,
          stream: tutorStream ? tutorStream.value : "All Streams",
          container: tutorMessages,
          submitBtn: tutorSend,
        });
      });

      document.querySelectorAll("[data-ai-prompt]").forEach((btn) => {
        btn.addEventListener("click", async function () {
          const q = btn.getAttribute("data-ai-prompt") || "";
          await sendAiCopilotTurn({
            query: q,
            stream: tutorStream ? tutorStream.value : "All Streams",
            container: tutorMessages,
            submitBtn: tutorSend,
          });
        });
      });
    }

    if (tutorClear && tutorMessages) {
      tutorClear.addEventListener("click", function () {
        aiCopilotHistory = [];
        sessionStorage.removeItem(SESSION_AI_KEY);
        tutorMessages.innerHTML =
          '<div class="chat-bubble chat-bubble-bot">Conversation reset! Ask me any study, exam, scholarship, or mentor question.</div>';
      });
    }

    // Floating Liquid Glass Copilot Drawer (#vc-ai-widget)
    const aiFab = document.getElementById("vc-ai-fab");
    const aiDrawer = document.getElementById("vc-ai-drawer");
    const aiDrawerClose = document.getElementById("vc-ai-close");
    const aiDrawerForm = document.getElementById("vc-ai-widget-form");
    const aiDrawerInput = document.getElementById("vc-ai-widget-input");
    const aiDrawerThread = document.getElementById("vc-ai-thread");
    const aiDrawerSend = document.getElementById("vc-ai-widget-send");

    if (aiDrawerThread && aiCopilotHistory.length) {
      aiCopilotHistory.forEach((turn) => appendAiTurnUI(aiDrawerThread, turn));
    }

    if (aiFab && aiDrawer) {
      const toggleDrawer = (open) => {
        aiDrawer.hidden = !open;
        aiFab.setAttribute("aria-expanded", String(open));
        if (open && aiDrawerInput) aiDrawerInput.focus();
      };
      aiFab.addEventListener("click", function () {
        toggleDrawer(aiDrawer.hidden);
      });
      if (aiDrawerClose) {
        aiDrawerClose.addEventListener("click", function () {
          toggleDrawer(false);
        });
      }
      if (aiDrawerForm && aiDrawerInput && aiDrawerThread) {
        aiDrawerForm.addEventListener("submit", async function (e) {
          e.preventDefault();
          const q = aiDrawerInput.value.trim();
          if (!q) return;
          aiDrawerInput.value = "";
          await sendAiCopilotTurn({
            query: q,
            stream: "All Streams",
            container: aiDrawerThread,
            submitBtn: aiDrawerSend,
          });
        });
      }
    }
  });
})();
