const DEFAULT_URL =
  "https://simssaqljkbwrfefzyoa.supabase.co/functions/v1/screen-posts";

const $ = (id) => document.getElementById(id);
const setStatus = (msg, isErr = false) => {
  const el = $("status");
  el.textContent = msg;
  el.classList.toggle("err", !!isErr);
};

// Render the screening outcome as stat tiles + top-match cards.
function renderResults(data) {
  $("statScreened").textContent = data.processed ?? 0;
  $("statQueued").textContent = data.queued ?? 0;

  const scored = Array.isArray(data.results) ? data.results.filter((r) => r.ok) : [];
  const top = scored
    .slice()
    .sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0))
    .slice(0, 6);

  const matches = $("matches");
  matches.innerHTML = "";
  if (top.length) {
    const title = document.createElement("p");
    title.className = "matches-title";
    title.textContent = "Top matches";
    matches.appendChild(title);

    top.forEach((r) => {
      const score = r.fitScore ?? 0;
      const cls = score >= 70 ? "hi" : score >= 40 ? "mid" : "lo";
      const card = document.createElement("div");
      card.className = "match";
      const s = document.createElement("span");
      s.className = `score ${cls}`;
      s.textContent = r.fitScore ?? "?";
      const reason = document.createElement("span");
      reason.className = "reason";
      reason.textContent = r.reason || "(no reason given)";
      card.append(s, reason);
      matches.appendChild(card);
    });
  }

  $("results").hidden = false;
  // Nudge the user toward the dashboard when there's something to review.
  $("adminLink").classList.toggle("pulse", (data.queued || 0) > 0);
}

// Load saved settings into the form.
async function loadSettings() {
  const cfg = await chrome.storage.sync.get(["functionUrl", "secret"]);
  $("functionUrl").value = cfg.functionUrl || DEFAULT_URL;
  $("secret").value = cfg.secret || "";
}

$("save").addEventListener("click", async () => {
  await chrome.storage.sync.set({
    functionUrl: $("functionUrl").value.trim() || DEFAULT_URL,
    secret: $("secret").value.trim(),
  });
  setStatus("Settings saved.");
});

// Runs INSIDE the LinkedIn page. Must be self-contained (no outer variables).
// Class-agnostic: finds inner-most blocks that hold a real chunk of post text,
// independent of LinkedIn's (frequently changing, obfuscated) class names.
// Returns { posts, debug, href }.
function scrapePosts() {
  const norm = (raw) =>
    String(raw || "")
      .split(" ").join(" ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  const total = document.querySelectorAll("*").length;
  const bodyTextLen = ((document.body && document.body.innerText) || "").length;

  // Collect candidate "leaf" text blocks: elements with a decent amount of text
  // whose text isn't almost entirely held by a single child (so we take the
  // inner-most meaningful block, not a giant wrapper).
  const blocks = [];
  const els = document.querySelectorAll("div, section, article, li, p, span");
  els.forEach((el) => {
    const raw = el.innerText || "";
    if (raw.length < 100 || raw.length > 4000) return;
    let childDominates = false;
    for (const c of el.children) {
      if ((c.innerText || "").length >= raw.length * 0.9) {
        childDominates = true;
        break;
      }
    }
    if (childDominates) return;
    blocks.push({
      tag: el.tagName,
      cls: String(el.className || "").slice(0, 100),
      len: raw.length,
      text: norm(raw),
    });
  });

  blocks.sort((a, b) => b.len - a.len);

  const seen = new Set();
  const posts = [];
  for (const b of blocks) {
    if (b.text.length < 80) continue;
    const key = b.text.slice(0, 160);
    if (seen.has(key)) continue;
    seen.add(key);
    posts.push(b.text);
  }

  return {
    posts: posts.slice(0, 30),
    debug: {
      total,
      bodyTextLen,
      blockCount: blocks.length,
      topClasses: blocks.slice(0, 8).map((b) => `${b.tag}.${b.cls}`),
    },
    href: location.href,
  };
}

const captureBtn = $("capture");
const setLoading = (on, label) => {
  captureBtn.disabled = on;
  captureBtn.lastChild.textContent = on
    ? ` ${label}`
    : " Capture & screen visible posts";
};

captureBtn.addEventListener("click", async () => {
  $("results").hidden = true;
  setLoading(true, "Reading posts…");
  setStatus("Reading posts on this page…");
  try {
    const cfg = await chrome.storage.sync.get(["functionUrl", "secret"]);
    const url = cfg.functionUrl || DEFAULT_URL;
    if (!cfg.secret) {
      setStatus("Set the Screen secret in Settings first.", true);
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url?.includes("linkedin.com")) {
      setStatus("Open your LinkedIn feed tab, then click Capture.", true);
      return;
    }

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePosts,
    });

    const posts = result?.posts || [];
    if (posts.length === 0) {
      setStatus(
        "No posts found on this page. Scroll your feed so posts are visible, then try again.\n\n" +
          "Debug: " + JSON.stringify(result?.debug || {}, null, 0),
        true,
      );
      return;
    }

    setLoading(true, `Screening ${posts.length} posts…`);
    setStatus(`Captured ${posts.length} posts. Screening with AI…`);
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-screen-secret": cfg.secret },
      body: JSON.stringify({ posts }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(`Error: ${data?.error || res.status}`, true);
      return;
    }

    renderResults(data);
    if ((data.queued || 0) > 0) {
      setStatus(`Found ${data.queued} good fit${data.queued === 1 ? "" : "s"} — open the dashboard to review & send.`);
    } else {
      setStatus("No strong matches in this batch. Scroll for more posts and capture again.");
    }
  } catch (e) {
    setStatus(`Failed: ${e?.message || e}`, true);
  } finally {
    setLoading(false);
  }
});

loadSettings();
