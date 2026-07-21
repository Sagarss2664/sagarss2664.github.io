# Portfolio Job Agent — Chrome extension

Captures the LinkedIn feed posts currently visible on your screen and sends them
to the `screen-posts` Supabase Edge Function, which uses AI to score fit, extract
the role/company/recruiter email, draft an application email, and queue the good
matches in `application_queue` for you to review in the admin dashboard.

**You** click the button while viewing **your own** feed — there is no background
bot, which keeps your LinkedIn account safe. It only reads posts already rendered
on the page, so scroll to load more before capturing.

## One-time setup

1. **Deploy the function** (see `supabase/functions/screen-posts/index.ts`) and set:
   - `BEDROCK_API_KEY`, `BEDROCK_REGION` (shared with `draft-application`)
   - `SCREEN_SECRET` — a long random string you invent (the extension must send it)
   Deploy with JWT verification off (the extension has no Supabase session):
   `supabase functions deploy screen-posts --no-verify-jwt`
2. **Run the DB migration** `supabase/migrations/20260721_application_queue.sql`.
3. **Load the extension:**
   - Chrome → `chrome://extensions`
   - Toggle **Developer mode** (top-right) ON
   - **Load unpacked** → select this `linkedin-agent-extension` folder
4. Click the extension icon → **Settings** → paste the same `SCREEN_SECRET` →
   **Save settings**. (The Function URL is pre-filled for your project.)

## Daily use

1. Open your LinkedIn feed, scroll through the posts you want considered.
2. Click the extension icon → **Capture & Screen visible posts**.
3. It reports how many were screened and how many good fits were queued.
4. Go to your portfolio **admin → Review Queue**, review the drafts, and send.

## Notes / limits

- LinkedIn changes its page markup often. If capture finds 0 posts, the CSS
  selectors in `popup.js` (`scrapePosts`) may need updating.
- Only posts with **80+ characters** of visible text are captured.
- Max 30 posts per capture (to keep AI cost/time reasonable).
- Many hiring posts have **no email** ("DM me" / "apply here"). Those are still
  queued if relevant, but you'll need to apply via their link manually.
- This reads only what's on your screen — it does not scroll or browse for you.
