// Supabase Edge Function: draft-application
// Drafts (and revises) a job-application email from a pasted recruiter context,
// using a model on Amazon Bedrock via the unified Converse API. The API key
// stays server-side — never in the browser.
//
// Setup:
//   supabase secrets set BEDROCK_API_KEY=<bedrock api key>
//   supabase secrets set BEDROCK_REGION=us-east-1
//   # default model is Qwen3-Next-80B (ON_DEMAND, covered by AWS free credits).
//   # override with any ON_DEMAND text model from your Bedrock catalog, e.g.:
//   #   supabase secrets set BEDROCK_MODEL_ID=amazon.nova-pro-v1:0
//   #   supabase secrets set BEDROCK_MODEL_ID=deepseek.v3.2
//   supabase functions deploy draft-application
//
// verify_jwt stays ON (the default), so only authenticated users (your admin
// login) can call it. Raw HTTP is used (no SDK dependency to pin in Deno).
// JSON output is prompt-driven so it works across all Bedrock model families.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_MODEL = "qwen.qwen3-next-80b-a3b";

// Real, verifiable accomplishments the email may draw from. The model must pick
// the 1-3 most relevant to each specific role and weave them in — never list all,
// never invent beyond these.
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
  "Three things I'd bring to it directly:",
  "",
  "- **RAG over product catalogs:** I diagnosed a multi-intent retrieval failure — one embedding for a multi-need query let the dominant intent crowd out the rest — and fixed it by splitting queries into parallel sub-queries against Pinecone, merged with Reciprocal Rank Fusion. Maps directly to catalog retrieval where one shopper query covers several products.",
  "- **Conversational chat-to-insight pipelines:** I built the production pipeline converting website and WhatsApp chats into structured customer profiles (Node.js/TypeScript, MongoDB, Redis), with an enrichment layer surfacing **6 signals per conversation** to drive precise recommendations.",
  "- **Prompt optimization & guardrails:** I **compressed intent-classification prompts by 53%** with zero accuracy loss on gpt-4o-mini, and built a self-improvement loop where an LLM-as-a-judge grades the agent's claims against per-tenant ground truth and drafts fixes for human approval.",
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

// Robustly pull a JSON object out of the model's text response.
function parseDraft(text: string): Record<string, string> {
  let t = (text ?? "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through to substring extraction */
  }
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s !== -1 && e !== -1 && e > s) {
    return JSON.parse(t.slice(s, e + 1));
  }
  throw new Error("Model did not return valid JSON");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const bedrockKey = Deno.env.get("BEDROCK_API_KEY");
    const region = Deno.env.get("BEDROCK_REGION") ?? "us-east-1";
    const model = Deno.env.get("BEDROCK_MODEL_ID") ?? DEFAULT_MODEL;
    if (!bedrockKey) return json({ error: "BEDROCK_API_KEY is not configured" }, 500);

    const { context, resumeUrl, profile, priorDraft, feedback } = await req.json();
    if (!context || !String(context).trim()) {
      return json({ error: "Missing recruiter context" }, 400);
    }

    const p = profile ?? {};
    const system = [
      `You are writing a compelling outreach email on behalf of ${p.name ?? "the candidate"}, an AI Engineer and Researcher at Yourlio AI.`,
      "About the candidate — real, verifiable facts to sell them (never contradict these, never invent beyond them):",
      "- AI Engineer & Researcher at Yourlio AI (https://www.yourlio.ai/about) — builds production AI/ML systems end to end. Reference the link so the recruiter can verify the work.",
      "",
      "Concrete accomplishments — pick the 1-3 MOST relevant to THIS role and weave them in naturally; do NOT list them all:",
      CANDIDATE_HIGHLIGHTS,
      p.location ? `- Based in ${p.location}.` : "",
      p.email ? `- Contact email: ${p.email}.` : "",
      p.phone ? `- Phone: ${p.phone}.` : "",
      "",
      "From the recruiter context provided, extract the recruiter's email, recruiter name (if present), the company, and the role.",
      "Then write the email from the RECRUITER'S point of view. It MUST be tailored to THIS specific post — never a mass template. Follow this EXACT structure:",
      "1. Greeting: address the recruiter by name if present, else a courteous greeting (e.g. 'Hi [Company] team,').",
      "2. INSIGHT HOOK (first line, no throat-clearing): open with a sharp, specific observation about the core problem or challenge THIS role/company is trying to solve (drawn from the post), then immediately state that the candidate solves exactly that as an AI Engineer at Yourlio AI. NEVER open with 'I'm applying for...', 'I am writing to...', or 'I am excited to...'.",
      "3. ALIGN & PROVE (the heart of the email): pull the specific requirements, responsibilities, skills, and tech the post actually lists, and address the ones the candidate genuinely matches. Weave in the 2-4 MOST relevant accomplishments from the dossier and map EACH one explicitly to a point the post raised, in the post's own terms, each backed by a concrete detail or metric. Go deep on the single strongest match (2-3 sentences), then connect the others more briefly. Never force in unrelated wins.",
      "4. CLEAR ASK: end the body with a specific, low-friction call to action, e.g. 'Open to a quick 15-minute chat this week?'.",
      "Always name Yourlio AI as the candidate's current role. Mirror the post's own language and priorities so it reads as written for THIS role specifically.",
      "BAN generic filler: 'I'm applying for', 'applied AI rigor', 'eager to bring this to your team', 'passionate', 'fast learner', 'I'd be a great fit', 'hit the ground running'.",
      "Confident and concrete, never humble-boring. Do NOT mention being a student. Aim for 180-260 words across 2-4 short paragraphs — rich enough to show real depth, still skimmable.",
      "EMPHASIS: wrap the 3-5 single most impactful phrases in **double asterisks** so they render bold — specifically the hard metrics/results and the one sharpest skill match (e.g. **cut latency 55%**, **shipped a design system used by 40+ engineers**). Emphasise sparingly and only real substance; never bold whole sentences or filler. If listing 2-3 concrete wins, format them as lines starting with '- ' so they read as a clean bullet list.",
      resumeUrl
        ? `- Include a line with the resume/portfolio links: ${resumeUrl}`
        : "",
      "- End the body with a distinctive P.S. conveying that THIS email was written and sent autonomously by an AI agent the candidate built — and if the recruiter wants to know how it works, just reply. Make it confident and intriguing (1-2 sentences).",
      `- Sign off with the candidate's name${p.email || p.phone ? " and contact details" : ""}.`,
      "",
      'For the subject: a specific, confident line, e.g. "AI Engineer for <Position> at <Company> — <Candidate Name>".',
      "Do not invent specific numbers, employers, or credentials beyond what is stated here.",
      "If the recruiter's email is not present in the context, use an empty string for recruiterEmail (do NOT guess an address).",
      "",
      WORKED_EXAMPLE,
      "",
      "OUTPUT FORMAT — respond with ONLY a single JSON object and nothing else (no markdown, no code fences, no commentary). It must have EXACTLY these string keys:",
      '{"recruiterEmail":"","recruiterName":"","company":"","position":"","subject":"","body":""}',
      "The body value uses \\n for line breaks. The ONLY markup allowed is **bold** for emphasis and '- ' for bullet lines — no other markdown (no headings, no #, no links syntax). No placeholders like [Your Name] — fill everything in.",
    ]
      .filter(Boolean)
      .join("\n");

    // Build the user turn. On a revision, include the prior draft + the feedback.
    let userText = `Recruiter context (pasted by the candidate):\n"""\n${context}\n"""`;
    if (priorDraft && feedback) {
      userText +=
        `\n\nYou previously drafted this:\n` +
        `Subject: ${priorDraft.subject ?? ""}\n` +
        `Body:\n${priorDraft.body ?? ""}\n\n` +
        `Revise the draft according to this feedback, keeping everything else intact:\n"""\n${feedback}\n"""`;
    }

    // Bedrock Converse API — uniform request/response shape across model families.
    const endpoint = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/converse`;
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${bedrockKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        system: [{ text: system }],
        messages: [{ role: "user", content: [{ text: userText }] }],
        inferenceConfig: { maxTokens: 2000, temperature: 0.5 },
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error("Bedrock error:", resp.status, errText);
      return json({ error: `Bedrock error (${resp.status}): ${errText.slice(0, 300)}` }, 502);
    }

    const data = await resp.json();
    const blocks = data?.output?.message?.content ?? [];
    const text = blocks
      .filter((b: { text?: string }) => typeof b.text === "string")
      .map((b: { text: string }) => b.text)
      .join("");
    if (!text) return json({ error: "No draft returned by the model" }, 502);

    const raw = parseDraft(text);
    const draft = {
      recruiterEmail: raw.recruiterEmail ?? "",
      recruiterName: raw.recruiterName ?? "",
      company: raw.company ?? "",
      position: raw.position ?? "",
      subject: raw.subject ?? "",
      body: raw.body ?? "",
    };
    return json({ draft });
  } catch (e) {
    console.error("draft-application error:", e);
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
