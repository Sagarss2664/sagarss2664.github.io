# Job Application feature — setup

The admin dashboard now has a **Job Applications** section: paste a recruiter's
message → AI drafts the email → review/revise → approve & send. It reuses your
existing Supabase + EmailJS setup. Three one-time steps are required.

## 1. Create the database table + policies

Run the migrations (or paste them into the Supabase SQL editor, in order):

```
supabase db push
# or run, in order:
#   supabase/migrations/20260717_job_applications.sql   (creates the table)
#   supabase/migrations/20260718_relax_rls_all_tables.sql (anon read/write policies)
```

Login is static/client-side (see `src/contexts/AuthContext.tsx`), so all reads and
writes use the anon key. `20260718_relax_rls_all_tables.sql` grants anon full
read/write on every app table (and the `portfolio-images` storage bucket) so
content edits, image uploads, and sent-application history all persist.

⚠️ Trade-off: anyone with the public anon key can then read/write these tables —
the admin UI is the only thing that issues writes, but the DB no longer gates it.

## 2. Deploy the Edge Function (the LLM proxy)

The LLM key must never live in the browser, so the model call runs in a Supabase
Edge Function. It calls **Amazon Bedrock** via the unified **Converse** API.

One-time in the AWS console:
1. **Amazon Bedrock → API keys →** generate a Bedrock API key.
2. (Only if a chosen model needs it) **Model access →** request access. Note:
   Claude/Anthropic models also require submitting the Anthropic "use case details"
   form and are often **not available** on standard/free-credit accounts. Most
   non-Claude ON_DEMAND models (Qwen, Amazon Nova, DeepSeek, Mistral, Llama) work
   immediately with no gate.

Default model is **`qwen.qwen3-next-80b-a3b`** (Qwen 3, ON_DEMAND — verified working,
covered by AWS free credits, great at this task). Override `BEDROCK_MODEL_ID` with any
ON_DEMAND text model in your catalog (e.g. `amazon.nova-pro-v1:0`, `deepseek.v3.2`,
`mistral.mistral-large-3-675b-instruct`).

```
supabase secrets set BEDROCK_API_KEY='<your Bedrock API key>'
supabase secrets set BEDROCK_REGION=us-east-1              # your region
# optional model override:
# supabase secrets set BEDROCK_MODEL_ID=amazon.nova-pro-v1:0
supabase functions deploy draft-application
```

Verify first with a raw Converse call (expect HTTP 200 with a model response):

```
curl -sS -w '\nHTTP %{http_code}\n' \
  "https://bedrock-runtime.us-east-1.amazonaws.com/model/qwen.qwen3-next-80b-a3b/converse" \
  -H "Authorization: Bearer $BEDROCK_API_KEY" -H "content-type: application/json" \
  -d '{"messages":[{"role":"user","content":[{"text":"reply with one word: pong"}]}],"inferenceConfig":{"maxTokens":16}}'
```

List every model your account can see:

```
curl -sS "https://bedrock.us-east-1.amazonaws.com/foundation-models" \
  -H "Authorization: Bearer $BEDROCK_API_KEY"
```

`verify_jwt` stays ON (the default), so only a logged-in admin can call it.

⚠️ Never put the key in the repo or client bundle — only as a Supabase secret.

## 3. Create the EmailJS template for recruiter emails

Your current templates only send to yourself. Add ONE new template so the app
can send to any recruiter:

1. In the EmailJS dashboard → **Email Templates → Create New Template**.
2. Set the template ID to **`template_job_application`**
   (must match `src/utils/sendEmail.ts`; or change the string there to match).
3. Configure the fields:
   - **To Email:** `{{to_email}}`   ← this is what makes the recipient dynamic
   - **To Name:** `{{to_name}}`
   - **From Name:** `{{from_name}}`
   - **Reply To:** `{{reply_to}}`
   - **Subject:** `{{subject}}`
   - **Content:** `{{message}}`
4. Save. It uses the same Service ID and Public Key already in `sendEmail.ts`.

## How it flows

```
Admin pastes context → "Draft with AI"
   → supabase.functions.invoke('draft-application')
   → Claude extracts recruiter email + role, returns a structured draft
Admin edits fields / types feedback → "Revise draft" (re-calls the function)
Admin → "Approve & Send" → confirm
   → EmailJS sends to the recruiter from your Gmail (reply-to = you)
   → the sent application is saved to job_applications (visible in "Sent history")
```

The resume link (`<site>/resume.pdf`) is passed to the model and included in the
email body automatically.
