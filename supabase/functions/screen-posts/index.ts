// Supabase Edge Function: screen-posts
// Receives a batch of LinkedIn post texts (from the browser extension), and for
// each one asks the LLM: is this a real, fitting opportunity for the candidate?
// If yes, it extracts the role/company/recruiter email and drafts an application
// email, then inserts a row into `application_queue` (status='pending') for the
// admin to review and send. The LLM key never leaves the server.
//
// Setup:
//   supabase secrets set BEDROCK_API_KEY=<key>            (shared with draft-application)
//   supabase secrets set BEDROCK_REGION=us-east-1
//   supabase secrets set SCREEN_SECRET=<a long random string>   # the extension must send this
//   supabase functions deploy screen-posts --no-verify-jwt      # extension has no Supabase session
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-screen-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_MODEL = "qwen.qwen3-next-80b-a3b";

// Who we're applying as, and what counts as a good fit. Edit and redeploy to tune.
const DEFAULT_PROFILE = {
  name: "Sagar Shegunashi",
  title: "AI Engineer & Researcher at Yourlio AI",
  email: "sagarshegunashi27@gmail.com",
  phone: "+91-8904646173",
  location: "Hubli, Karnataka, India",
};
const DEFAULT_CRITERIA = [
  "The candidate is an early-career AI Engineer & Researcher (currently at Yourlio AI) with hands-on production experience in LLMs/AI agents, applied ML, RAG, prompt engineering, and full-stack development (Node.js/TypeScript, Python). Also open to internships.",
  "",
  "Score each post 0-100 for fit, using these bands:",
  "- 80-95 (STRONG, prioritize): Data Science, Machine Learning, or AI/ML roles; AND any internship / trainee / apprentice program in software, data, or AI suitable for a student or fresher.",
  "- 55-74 (GOOD): software engineering, full-stack, frontend, backend, or web-development roles/internships; other entry-level/fresher tech roles closely related to programming or data.",
  "- 30-54 (WEAK): tech-adjacent roles that only loosely match, or otherwise on-topic roles that demand 3+ years of experience.",
  "- 0-29 or relevant=false: NOT an actual hiring post (motivational/advice/news/celebration/self-promotion/course or webinar ads), OR hiring for unrelated fields (sales, marketing, finance, HR, pure hardware, non-tech), OR senior/lead roles clearly needing many years of experience.",
  "",
  "Location: India (remote, hybrid, or on-site in Karnataka / Bengaluru / Hubli) or fully-remote-worldwide roles are fine. A role that is strictly on-site OUTSIDE India lowers the score.",
  "Treat internships and 'hiring freshers / 2024/2025/2026 batch' posts as high-value even for small/unknown companies.",
  "Set relevant=true only when the post is genuinely offering a role the candidate could apply to. Extract the recruiter email only if it is explicitly written in the post (never invent one); it's fine to be relevant with no email.",
].join("\n");
const RESUME_LINKS =
  "Resume (Google Drive): https://drive.google.com/file/d/1GaJ0a_wyqqobWmOQ_edRrwZEFcB2-ibQ/view?usp=drive_link — Resume (portfolio site): https://sagarss2664.github.io/resume.pdf";

// Real, verifiable accomplishments — pick the 1-3 most relevant per role, weave in
// naturally, never list all, never invent beyond these.
const CANDIDATE_HIGHLIGHTS = [
  "1. MCP Connectors / Conversational Analytics — Built MCP server connectors that expose a brand's live customer, catalog, recommendation, and analytics data as AI-callable tools inside any MCP client (e.g. Claude). A brand connects their store once, then talks to their own business in plain language — no dashboard, no exports — e.g. 'What were my sales today?', 'Which product drove the most revenue this week?', 'Why aren't customers buying?', 'What are people asking my AI assistant the most?'. Replaced fixed BI reports with on-demand conversational insight so the dashboard is no longer the only door to the data. Product insight: people reach for a chat box first, so meet brand owners in the conversation. Stack: Node.js, TypeScript, MCP, MongoDB, OpenAI.",
  "2. Customer/User Profile Enrichment — Parallel enrichment system that splits profile extraction from product extraction and surfaces 6 customer signals per conversation (intent, budget, goals, concerns, support needs, preferences), plus shopping preferences (size, style, budget, behavior) to filter irrelevant products and drive precise recommendations. Business impact: higher conversion, better ad ROI, better satisfaction.",
  "3. Product Enrichment — Product-intent extraction from conversations, plus product-comparison and benchmarking research that guides recommendation strategy.",
  "4. Core production LLM pipeline — Converts website + WhatsApp chats into structured business data (customer profiles, product intent, recommendations). Stack: Node.js/TypeScript, MongoDB, Redis, RabbitMQ.",
  "5. Prompt Engineering & Optimization — Compressed intent-classification prompts by 53% with zero accuracy loss, lowering token cost and latency on gpt-4o-mini. Built a database-backed, per-widget prompt-override framework letting non-engineers tune recommendation prompts in production with zero redeploys.",
  "6. Self-Improvement Loop / Hallucination Reduction — Claim-evaluator + truth-resolver + analytics pipeline that daily extracts the claims the agent made from real shopper conversations; an LLM-as-a-judge grades each claim against per-tenant ground truth (supported / hallucination / knowledge-gap — key insight: ground truth is per-tenant, not universal, so missing data is a gap, not a lie, with a different fix path); a second LLM drafts the exact fix (prompt edit, new skill, or ready-to-approve FAQ), dedup'd against existing knowledge; a human review queue is the only write path to production (AI proposes, human approves).",
  "7. RAG / Retrieval Engineering — Diagnosed a multi-intent query failure (compressing 'belly fat + sleep + gut' into one embedding creates a centroid where the dominant intent crowds out weaker ones) and fixed it by splitting multi-intent queries into parallel sub-queries against Pinecone, then merging with Reciprocal Rank Fusion (RRF, Cormack et al. SIGIR 2009) — rank-based rather than raw-score-based, since score distributions differ across sub-queries.",
  "Research & recognition: 4 peer-reviewed AI/ML papers; CRM 2025 Best Paper (sign-language recognition); Grapho Genius handwriting CNN; a sign-language CNN-LSTM system; Ingenium 2025 selection; Seva Prerak Award.",
].join("\n");

// One gold-standard example the model imitates for DEPTH, tailoring, and format.
const EXAMPLE_POST =
  "We're hiring an AI Engineer at NovaRetail. You'll build LLM-powered features for our e-commerce platform: RAG over product catalogs, conversational shopping assistants, and pipelines that turn customer chats into insights. Must have strong Python and hands-on RAG/retrieval experience, plus a track record shipping LLM apps to production. Bonus: prompt optimization and eval/guardrails. Interested? Email careers@novaretail.io or DM me. — Priya Nair, Talent @ NovaRetail";
const EXAMPLE_BODY = [
  "Hi Priya,",
  "",
  "Turning customer chats into a shopping assistant that actually converts is the exact problem I work on daily as an AI Engineer at Yourlio AI — so your NovaRetail AI Engineer role reads like my current job description.",
  "",
  "On RAG over product catalogs: I diagnosed a multi-intent retrieval failure — a single embedding for a query spanning several needs let the dominant intent crowd out the rest — and fixed it by splitting queries into parallel sub-queries against Pinecone, merged with Reciprocal Rank Fusion. That maps directly to catalog retrieval where one shopper query covers multiple products.",
  "",
  "On conversational assistants and chat-to-insight pipelines: I built the production pipeline that converts website and WhatsApp chats into structured customer profiles and product-intent signals (Node.js/TypeScript, MongoDB, Redis), with a parallel enrichment layer surfacing 6 signals per conversation to drive precise recommendations.",
  "",
  "On your prompt-optimization and guardrails bonus: I compressed intent-classification prompts by 53% with zero accuracy loss on gpt-4o-mini, and built a self-improvement loop where an LLM-as-a-judge grades the agent's claims against per-tenant ground truth and drafts fixes for human approval.",
  "",
  "Open to a quick 15-minute chat this week to walk through how these map to NovaRetail's roadmap?",
  "",
  "Resume (Google Drive): https://drive.google.com/file/d/1GaJ0a_wyqqobWmOQ_edRrwZEFcB2-ibQ/view?usp=drive_link — Resume (portfolio site): https://sagarss2664.github.io/resume.pdf",
  "",
  "P.S. This email was written and sent autonomously by an AI agent I built — reply if you'd like to see how it works.",
  "",
  "Sagar Shegunashi",
  "sagarshegunashi27@gmail.com | +91-8904646173",
].join("\n");
const WORKED_EXAMPLE = [
  "WORKED EXAMPLE — imitate this DEPTH, tailoring, and structure. Adapt fully to the ACTUAL post; NEVER reuse this example's company, names, or wording:",
  "",
  `Example post:\n"""\n${EXAMPLE_POST}\n"""`,
  "",
  "Ideal JSON response for that post:",
  JSON.stringify({
    relevant: true,
    fitScore: 88,
    reason: "AI Engineer role centered on RAG, conversational assistants, and chat-to-insight pipelines — a direct match.",
    recruiterEmail: "careers@novaretail.io",
    recruiterName: "Priya Nair",
    company: "NovaRetail",
    position: "AI Engineer",
    subject: "AI Engineer at NovaRetail — conversational commerce is my day job (Sagar Shegunashi)",
    body: EXAMPLE_BODY,
  }),
].join("\n");

const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });

function parseJsonObject(text: string): Record<string, unknown> {
  let t = (text ?? "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through */
  }
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s !== -1 && e !== -1 && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new Error("Model did not return valid JSON");
}

async function screenOne(
  post: string,
  bedrockKey: string,
  region: string,
  model: string,
  profile: typeof DEFAULT_PROFILE,
  criteria: string,
): Promise<Record<string, unknown>> {
  const system = [
    `You screen LinkedIn feed posts for ${profile.name} — an AI Engineer & Researcher at Yourlio AI (https://www.yourlio.ai/about), based in ${profile.location}, email ${profile.email}.`,
    "",
    "Concrete accomplishments to draw from when a post is a fit — pick the 1-3 MOST relevant to that role, weave in naturally, never list all, never invent beyond these:",
    CANDIDATE_HIGHLIGHTS,
    "",
    "FIT CRITERIA:",
    criteria,
    "",
    "Given ONE LinkedIn post, decide whether it is a genuine hiring/opportunity post that fits the candidate.",
    "If it IS a fit, extract the recruiter's email (only if explicitly present — never invent one), recruiter name, company, and role, then write a compelling outreach email tailored to THIS post — never a mass template. Follow this EXACT structure:",
    "1. Greeting: recruiter by name if present, else a courteous greeting (e.g. 'Hi [Company] team,').",
    "2. INSIGHT HOOK (first line, no throat-clearing): a sharp, specific observation about the core problem THIS role/company is solving (from the post), then immediately state the candidate solves exactly that as an AI Engineer at Yourlio AI. NEVER open with 'I'm applying for...', 'I am writing to...', or 'I am excited to...'.",
    "3. ALIGN & PROVE (the heart of the email): pull the specific requirements, responsibilities, skills, and tech the post lists, and address the ones the candidate genuinely matches. Weave in the 2-4 MOST relevant accomplishments from the dossier and map EACH explicitly to a point the post raised, in the post's own terms, each backed by a concrete detail or metric. Go deep on the strongest match (2-3 sentences), then connect the others briefly. Never force in unrelated wins.",
    "4. CLEAR ASK: end the body with a specific, low-friction call to action, e.g. 'Open to a quick 15-minute chat this week?'.",
    "Always name Yourlio AI as the candidate's current role. Mirror the post's own language and priorities so it reads as written for THIS role. BAN filler: 'I'm applying for', 'applied AI rigor', 'eager to bring this to your team', 'passionate', 'fast learner', 'great fit', 'hit the ground running'. Do NOT mention being a student. Aim for 180-260 words across 2-4 short paragraphs — rich but skimmable.",
    `- Include a line with the resume/portfolio links: ${RESUME_LINKS}`,
    "- End the body with a distinctive P.S. conveying that this email was written and sent autonomously by an AI agent the candidate built — and if they want to know how, just reply. Make it confident and intriguing.",
    `- Sign off as ${profile.name} with contact details (${profile.email}, ${profile.phone}).`,
    "- Do not invent specific metrics, employers, or credentials beyond what is stated here.",
    "If it is NOT a fit, set relevant=false and leave the email fields empty.",
    "",
    WORKED_EXAMPLE,
    "",
    "OUTPUT: respond with ONLY one JSON object, no markdown/fences/commentary, with EXACTLY these keys:",
    '{"relevant":true|false,"fitScore":0-100,"reason":"one short sentence","recruiterEmail":"","recruiterName":"","company":"","position":"","subject":"","body":""}',
    "body is plain text using \\n for line breaks, fully filled in (no placeholders like [Your Name]).",
  ].join("\n");

  const endpoint = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/converse`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${bedrockKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      system: [{ text: system }],
      messages: [{ role: "user", content: [{ text: `LinkedIn post:\n"""\n${post}\n"""` }] }],
      inferenceConfig: { maxTokens: 1500, temperature: 0.4 },
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Bedrock ${resp.status}: ${errText.slice(0, 200)}`);
  }
  const data = await resp.json();
  const blocks = data?.output?.message?.content ?? [];
  const text = blocks
    .filter((b: { text?: string }) => typeof b.text === "string")
    .map((b: { text: string }) => b.text)
    .join("");
  return parseJsonObject(text);
}

// Simple id without external deps.
let idCounter = 0;
function makeId(): string {
  idCounter += 1;
  return `q_${Date.now?.() ?? ""}_${idCounter}_${Math.floor(performance.now())}`;
}

// Normalised key so the same post captured twice maps to one entry.
const postKey = (t: string) =>
  String(t ?? "").trim().replace(/\s+/g, " ").slice(0, 200).toLowerCase();

// Post keys already sitting in the queue as pending/sent, so we never queue the
// same LinkedIn post twice across repeated captures.
async function fetchExistingPostKeys(): Promise<Set<string>> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return new Set();
  const resp = await fetch(
    `${url}/rest/v1/application_queue?select=post_text&status=in.(pending,sent)`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  if (!resp.ok) return new Set();
  const rows = (await resp.json()) as Array<{ post_text?: string }>;
  return new Set(rows.map((r) => postKey(r.post_text ?? "")));
}

async function insertRow(row: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase env not available");
  const resp = await fetch(`${url}/rest/v1/application_queue`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!resp.ok) throw new Error(`Insert failed ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const secret = Deno.env.get("SCREEN_SECRET");
    if (secret && req.headers.get("x-screen-secret") !== secret) {
      return json({ error: "Unauthorized" }, 401);
    }

    const bedrockKey = Deno.env.get("BEDROCK_API_KEY");
    const region = Deno.env.get("BEDROCK_REGION") ?? "us-east-1";
    const model = Deno.env.get("BEDROCK_MODEL_ID") ?? DEFAULT_MODEL;
    if (!bedrockKey) return json({ error: "BEDROCK_API_KEY is not configured" }, 500);

    const body = await req.json();
    const posts: string[] = Array.isArray(body?.posts) ? body.posts : [];
    const profile = { ...DEFAULT_PROFILE, ...(body?.profile ?? {}) };
    const criteria: string = body?.criteria ?? DEFAULT_CRITERIA;
    const minScore: number = Number.isFinite(body?.minScore) ? body.minScore : 55;

    const clean = posts.map((p) => String(p ?? "").trim()).filter((p) => p.length > 60).slice(0, 30);
    if (clean.length === 0) return json({ error: "No usable posts provided" }, 400);

    let queued = 0;
    const results: Array<Record<string, unknown>> = [];

    // Seed with what's already queued so re-captures don't create duplicates,
    // and grow it as we insert within this run (dedupes the batch too).
    const seenKeys = await fetchExistingPostKeys();

    // Process in small chunks to avoid Bedrock throttling.
    for (let i = 0; i < clean.length; i += 4) {
      const chunk = clean.slice(i, i + 4);
      const settled = await Promise.allSettled(
        chunk.map((post) => screenOne(post, bedrockKey, region, model, profile, criteria)),
      );
      for (let j = 0; j < settled.length; j++) {
        const post = chunk[j];
        const s = settled[j];
        if (s.status !== "fulfilled") {
          results.push({ ok: false, error: (s.reason as Error)?.message ?? "screen failed" });
          continue;
        }
        const r = s.value;
        const relevant = r.relevant === true;
        const fitScore = Number(r.fitScore ?? 0);
        const key = postKey(post);
        const duplicate = seenKeys.has(key);
        results.push({ ok: true, relevant, fitScore, reason: r.reason, company: r.company, position: r.position, duplicate });
        if (relevant && fitScore >= minScore && !duplicate) {
          seenKeys.add(key);
          await insertRow({
            id: makeId(),
            post_text: post,
            relevant: true,
            fit_score: fitScore,
            reason: String(r.reason ?? ""),
            recruiter_email: String(r.recruiterEmail ?? ""),
            recruiter_name: String(r.recruiterName ?? ""),
            company: String(r.company ?? ""),
            position: String(r.position ?? ""),
            subject: String(r.subject ?? ""),
            body: String(r.body ?? ""),
            source: "linkedin",
            status: "pending",
          });
          queued += 1;
        }
      }
    }

    return json({ processed: clean.length, queued, results });
  } catch (e) {
    console.error("screen-posts error:", e);
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
