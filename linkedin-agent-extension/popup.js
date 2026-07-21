const DEFAULT_URL =
  "https://simssaqljkbwrfefzyoa.supabase.co/functions/v1/screen-posts";

const $ = (id) => document.getElementById(id);
const setStatus = (msg) => ($("status").textContent = msg);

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

$("capture").addEventListener("click", async () => {
  setStatus("Reading posts on this page…");
  try {
    const cfg = await chrome.storage.sync.get(["functionUrl", "secret"]);
    const url = cfg.functionUrl || DEFAULT_URL;
    if (!cfg.secret) {
      setStatus("Set the Screen secret in Settings first.");
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url?.includes("linkedin.com")) {
      setStatus("Open your LinkedIn feed tab, then click Capture.");
      return;
    }

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePosts,
    });

    const posts = result?.posts || [];
    if (posts.length === 0) {
      setStatus(
        "No posts found.\n\nDebug (send me this):\n" +
          "URL: " + (result?.href || "?") + "\n" +
          "Facts: " + JSON.stringify(result?.debug || {}, null, 0),
      );
      return;
    }

    setStatus(`Captured ${posts.length} posts. Screening with AI…`);
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-screen-secret": cfg.secret },
      body: JSON.stringify({ posts }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(`Error: ${data?.error || res.status}`);
      return;
    }

    let msg = `Done.\nScreened: ${data.processed}\nQueued (good fits): ${data.queued}`;
    if (data.queued === 0 && Array.isArray(data.results)) {
      const errors = data.results.filter((r) => !r.ok).length;
      const scored = data.results.filter((r) => r.ok);
      const top = scored
        .slice()
        .sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0))
        .slice(0, 5)
        .map((r) => `• ${r.fitScore ?? "?"} — ${r.reason || "(no reason)"}`)
        .join("\n");
      msg +=
        `\n\nWhy 0 queued (send me this):\n` +
        `errors: ${errors} / ${data.results.length}\n` +
        `top scores + reasons:\n${top || "(none scored)"}`;
    } else {
      msg += `\n\nOpen your admin → Review Queue to approve & send.`;
    }
    setStatus(msg);
  } catch (e) {
    setStatus(`Failed: ${e?.message || e}`);
  }
});

loadSettings();
