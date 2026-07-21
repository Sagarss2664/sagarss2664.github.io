import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Send, Loader2, Trash, RefreshCw, Mail, Wand2, Pencil, Eye, Building2, User, Briefcase } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import {
  getProfile,
  saveJobApplication,
  deleteJobApplication,
  generateId,
  JobApplication,
  ProfileInfo,
} from "@/services/storageService";
import { fetchJobApplications } from "@/services/dataClient";
import { draftApplication, DraftResult } from "@/services/aiService";
import { sendJobApplication } from "@/utils/sendEmail";
import { toPlainText } from "@/utils/emailText";

interface JobApplicationSectionProps {
  profile?: ProfileInfo | null;
}

const emptyDraft: DraftResult = {
  recruiterEmail: "",
  recruiterName: "",
  company: "",
  position: "",
  subject: "",
  body: "",
};

const JobApplicationSection: React.FC<JobApplicationSectionProps> = ({ profile }) => {
  const { toast } = useToast();
  const effectiveProfile = profile ?? getProfile();

  const [context, setContext] = useState("");
  const [feedback, setFeedback] = useState("");
  const [draft, setDraft] = useState<DraftResult | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [revising, setRevising] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const [history, setHistory] = useState<JobApplication[]>([]);

  useEffect(() => {
    let mounted = true;
    fetchJobApplications()
      .then((apps) => {
        if (mounted) setHistory(apps);
      })
      .catch(() => {
        /* table may not exist yet — ignore */
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Both resume links go into the email: the Google Drive copy and the site copy.
  const driveResume =
    "https://drive.google.com/file/d/1GaJ0a_wyqqobWmOQ_edRrwZEFcB2-ibQ/view?usp=drive_link";
  const siteResume = "https://sagarss2664.github.io/resume.pdf";
  const resumeUrl = `Resume (Google Drive): ${driveResume} — Resume (portfolio site): ${siteResume}`;

  // Identity used for job-application emails (kept separate from the site profile).
  const applicantName = "Sagar Shegunashi";
  const applicantEmail = "sagarshegunashi27@gmail.com";

  const buildProfilePayload = () => ({
    name: applicantName,
    title: effectiveProfile?.title,
    email: applicantEmail,
    phone: effectiveProfile?.phone,
    location: effectiveProfile?.location,
  });

  const handleDraft = async () => {
    if (!context.trim()) {
      toast({
        title: "Paste some context first",
        description: "Add the recruiter's email and role details, then draft.",
        variant: "destructive",
      });
      return;
    }
    setDrafting(true);
    try {
      const result = await draftApplication({
        context,
        resumeUrl,
        profile: buildProfilePayload(),
      });
      setDraft(result);
      toast({ title: "Draft ready", description: "Review it, revise, or send." });
    } catch (e: any) {
      toast({
        title: "Couldn't draft",
        description: e?.message || "Something went wrong.",
        variant: "destructive",
      });
    } finally {
      setDrafting(false);
    }
  };

  const runRevise = async (instruction: string) => {
    if (!draft) return;
    if (!instruction.trim()) {
      toast({
        title: "Add your changes",
        description: "Describe what to change, or tap a quick option.",
        variant: "destructive",
      });
      return;
    }
    setRevising(true);
    try {
      const result = await draftApplication({
        context,
        resumeUrl,
        profile: buildProfilePayload(),
        priorDraft: draft,
        feedback: instruction,
      });
      setDraft(result);
      setFeedback("");
      toast({ title: "Draft revised", description: `Applied: “${instruction}”` });
    } catch (e: any) {
      toast({
        title: "Couldn't revise",
        description: e?.message || "Something went wrong.",
        variant: "destructive",
      });
    } finally {
      setRevising(false);
    }
  };

  const handleRevise = () => runRevise(feedback);

  // One-tap common revisions.
  const REVISION_PRESETS = [
    "Make it shorter and punchier",
    "Make it more formal",
    "Make it warmer / more personable",
    "Stronger opening hook",
    "Add more technical depth",
    "Tighten the call to action",
  ];

  const updateDraftField = (field: keyof DraftResult, value: string) => {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  // Render inline **bold** spans within a line of the email body.
  const renderInline = (text: string): React.ReactNode =>
    text.split(/(\*\*.+?\*\*)/g).map((part, i) =>
      part.length > 4 && part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <span key={i}>{part}</span>
      )
    );

  // Render the draft body the way it reads as an email: paragraphs, bullet
  // lists, and real bold for **emphasis**. Styling (Georgia serif) comes from
  // the wrapper so this stays purely structural.
  const renderBody = (body: string): React.ReactNode => {
    const blocks: React.ReactNode[] = [];
    let list: string[] = [];
    let para: string[] = [];
    const flushPara = (key: string) => {
      if (para.length) {
        blocks.push(
          <p key={key} className="whitespace-pre-wrap">
            {renderInline(para.join("\n"))}
          </p>
        );
        para = [];
      }
    };
    const flushList = (key: string) => {
      if (list.length) {
        const items = list;
        blocks.push(
          <ul key={key} className="list-disc space-y-1 pl-5">
            {items.map((li, i) => (
              <li key={i}>{renderInline(li)}</li>
            ))}
          </ul>
        );
        list = [];
      }
    };
    body.split("\n").forEach((line, i) => {
      const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
      if (bullet) {
        flushPara(`p-${i}`);
        list.push(bullet[1]);
      } else if (line.trim() === "") {
        flushPara(`p-${i}`);
        flushList(`l-${i}`);
      } else {
        flushList(`l-${i}`);
        para.push(line);
      }
    });
    flushPara("p-end");
    flushList("l-end");
    return blocks;
  };

  const handleConfirmSend = async () => {
    if (!draft) return;
    setConfirmOpen(false);
    setSending(true);
    try {
      await sendJobApplication({
        to_email: draft.recruiterEmail,
        to_name: draft.recruiterName,
        subject: draft.subject,
        // Sent as clean plain text — strip the **bold**/bullet markup used for
        // the rich preview so the recruiter never sees literal asterisks.
        message: toPlainText(draft.body),
        from_name: applicantName,
        reply_to: applicantEmail,
      });

      const record: JobApplication = {
        id: generateId(),
        recruiterEmail: draft.recruiterEmail,
        recruiterName: draft.recruiterName,
        company: draft.company,
        position: draft.position,
        subject: draft.subject,
        body: draft.body,
        contextRaw: context,
        status: "sent",
        createdAt: new Date().toISOString(),
        sentAt: new Date().toISOString(),
      };
      saveJobApplication(record);
      setHistory((prev) => [record, ...prev]);

      toast({
        title: "Application sent",
        description: `Emailed ${draft.recruiterEmail}.`,
      });

      // reset
      setDraft(null);
      setContext("");
      setFeedback("");
    } catch (e: any) {
      toast({
        title: "Failed to send",
        description: e?.message || "Check the EmailJS template and recruiter email.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteHistory = (id: string) => {
    deleteJobApplication(id);
    setHistory((prev) => prev.filter((a) => a.id !== id));
    toast({ title: "Removed from history" });
  };

  const canSend = !!draft && !!draft.recruiterEmail.trim() && !!draft.subject.trim() && !!draft.body.trim();

  return (
    <section id="job-applications" className="py-16">
      <div className="container mx-auto">
        <SectionHeading
          title="Job Applications"
          subtitle="Paste a recruiter's message, let AI draft the reply, review it, and send."
        />

        {/* Context input */}
        <motion.div
          className="glass-card rounded-lg p-6 max-w-3xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="space-y-2">
            <Label>Recruiter context</Label>
            <Textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              rows={7}
              placeholder="Paste the recruiter's email / message here, including their email address, the company, and the position…"
            />
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={handleDraft} disabled={drafting}>
              {drafting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Drafting…
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" /> Draft with AI
                </>
              )}
            </Button>
          </div>
        </motion.div>

        {/* Draft review */}
        {draft && (
          <motion.div
            className="max-w-3xl mx-auto mt-6"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            {/* Email card */}
            <div className="glass-card rounded-xl overflow-hidden relative">
              {revising && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/70 backdrop-blur-[2px]">
                  <div className="flex items-center gap-2 text-sm font-medium text-accent">
                    <Loader2 className="h-4 w-4 animate-spin" /> Revising your draft…
                  </div>
                </div>
              )}

              {/* Card header with Preview / Edit toggle */}
              <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Mail className="h-4 w-4 text-accent" />
                  {editing ? "Editing draft" : "Draft preview"}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditing((v) => !v)}
                  disabled={revising}
                >
                  {editing ? (
                    <>
                      <Eye className="mr-2 h-4 w-4" /> Preview
                    </>
                  ) : (
                    <>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </>
                  )}
                </Button>
              </div>

              {editing ? (
                /* Edit mode — form fields */
                <div className="space-y-4 p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Recruiter email</Label>
                      <Input
                        value={draft.recruiterEmail}
                        onChange={(e) => updateDraftField("recruiterEmail", e.target.value)}
                        placeholder="recruiter@company.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Recruiter name</Label>
                      <Input
                        value={draft.recruiterName}
                        onChange={(e) => updateDraftField("recruiterName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Company</Label>
                      <Input
                        value={draft.company}
                        onChange={(e) => updateDraftField("company", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Position</Label>
                      <Input
                        value={draft.position}
                        onChange={(e) => updateDraftField("position", e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Subject</Label>
                    <Input
                      value={draft.subject}
                      onChange={(e) => updateDraftField("subject", e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <Label>Body</Label>
                      <span className="text-xs text-muted-foreground">
                        Wrap text in <code className="rounded bg-muted px-1">**stars**</code> for bold, start a line with <code className="rounded bg-muted px-1">-</code> for a bullet
                      </span>
                    </div>
                    <Textarea
                      value={draft.body}
                      onChange={(e) => updateDraftField("body", e.target.value)}
                      rows={12}
                      className="font-serif text-[15px] leading-relaxed"
                    />
                  </div>
                </div>
              ) : (
                /* Preview mode — rendered like a real email */
                <div className="p-5">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex gap-3">
                      <span className="w-16 shrink-0 text-xs uppercase tracking-wide text-muted-foreground pt-0.5">
                        To
                      </span>
                      <span className={draft.recruiterEmail ? "font-medium break-all" : "italic text-muted-foreground"}>
                        {draft.recruiterEmail || "No email yet — add one in Edit"}
                      </span>
                    </div>
                    <div className="flex gap-3">
                      <span className="w-16 shrink-0 text-xs uppercase tracking-wide text-muted-foreground pt-0.5">
                        Subject
                      </span>
                      <span className={draft.subject ? "font-serif font-semibold" : "italic text-muted-foreground"}>
                        {draft.subject || "No subject yet"}
                      </span>
                    </div>
                  </div>

                  {(draft.recruiterName || draft.company || draft.position) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {draft.recruiterName && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                          <User className="h-3 w-3" /> {draft.recruiterName}
                        </span>
                      )}
                      {draft.company && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                          <Building2 className="h-3 w-3" /> {draft.company}
                        </span>
                      )}
                      {draft.position && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                          <Briefcase className="h-3 w-3" /> {draft.position}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="my-4 border-t border-border/60" />

                  <div className="space-y-3 font-serif text-[15px] leading-relaxed text-foreground/90">
                    {draft.body.trim() ? (
                      renderBody(draft.body)
                    ) : (
                      <span className="italic text-muted-foreground">
                        Empty body — add content in Edit, or ask AI to refine below.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Refine dock */}
            <div className="glass-card mt-4 rounded-xl p-4">
              <div className="mb-3 flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-accent" />
                <span className="text-sm font-semibold">Refine with AI</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  — tap a quick change or write your own
                </span>
              </div>

              <div className="mb-3 flex flex-wrap gap-2">
                {REVISION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => runRevise(preset)}
                    disabled={revising}
                    className="rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs font-medium transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent disabled:opacity-50"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <Textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleRevise();
                    }
                  }}
                  rows={2}
                  placeholder="Or describe your own change…"
                  className="w-full resize-none"
                  disabled={revising}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    ⌘/Ctrl + Enter to apply
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRevise}
                    disabled={revising || !feedback.trim()}
                    className="ml-auto"
                  >
                    {revising ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Revising…
                      </>
                    ) : (
                      <>
                        <RefreshCw className="mr-2 h-4 w-4" /> Revise
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-4 flex items-center justify-between">
              <Button
                variant="ghost"
                onClick={() => {
                  setDraft(null);
                  setEditing(false);
                }}
                disabled={revising || sending}
              >
                Discard
              </Button>
              <div className="flex flex-col items-end gap-1">
                <Button
                  onClick={() => setConfirmOpen(true)}
                  disabled={!canSend || sending || revising}
                >
                  {sending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" /> Approve &amp; Send
                    </>
                  )}
                </Button>
                {!canSend && (
                  <p className="text-xs text-muted-foreground">
                    Add a recruiter email, subject, and body to send.
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* History */}
        {history.length > 0 && (
          <div className="max-w-3xl mx-auto mt-10">
            <h3 className="text-lg font-bold mb-4">Sent history</h3>
            <div className="space-y-3">
              {history.map((app) => (
                <div
                  key={app.id}
                  className="glass-card rounded-lg p-4 flex items-start justify-between"
                >
                  <div>
                    <p className="font-medium">
                      {app.position || app.subject}
                      {app.company ? ` · ${app.company}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {app.recruiterEmail}
                      {app.sentAt
                        ? ` · ${new Date(app.sentAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteHistory(app.id)}
                    aria-label="Delete"
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Send confirmation */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this application?</AlertDialogTitle>
            <AlertDialogDescription>
              This will email{" "}
              <strong className="font-semibold">{draft?.recruiterEmail}</strong> from
              your account. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmSend}>Send</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

export default JobApplicationSection;
