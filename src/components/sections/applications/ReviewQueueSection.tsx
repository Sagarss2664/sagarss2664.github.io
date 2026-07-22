import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Send, Loader2, X, RefreshCw, Inbox } from "lucide-react";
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
  QueueItem,
  updateQueueItem,
  saveJobApplication,
  generateId,
} from "@/services/storageService";
import { fetchApplicationQueue } from "@/services/dataClient";
import { sendJobApplication } from "@/utils/sendEmail";
import LinkedInPostCard from "./LinkedInPostCard";

// Normalised key for a post so the same LinkedIn post captured more than once
// collapses to a single entry (guards against duplicate rows in the queue).
const postKey = (text: string) =>
  (text || "").trim().replace(/\s+/g, " ").slice(0, 200).toLowerCase();

// Keep only pending items, de-duplicated by post text. Items arrive ordered by
// fit score (desc), so the first occurrence we keep is the best-scored one.
const dedupePending = (all: QueueItem[]): QueueItem[] => {
  const seen = new Set<string>();
  const out: QueueItem[] = [];
  for (const item of all) {
    if (item.status !== "pending") continue;
    const key = postKey(item.postText);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

const scoreColor = (s: number) =>
  s >= 80 ? "bg-green-500/15 text-green-500"
  : s >= 65 ? "bg-emerald-500/15 text-emerald-500"
  : "bg-amber-500/15 text-amber-500";

const ReviewQueueSection: React.FC = () => {
  const { toast } = useToast();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [confirmItem, setConfirmItem] = useState<QueueItem | null>(null);

  const load = () => {
    setLoading(true);
    fetchApplicationQueue()
      .then((all) => setItems(dedupePending(all)))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const updateField = (id: string, field: keyof QueueItem, value: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, [field]: value } : i)));
  };

  const handleReject = (item: QueueItem) => {
    updateQueueItem({ ...item, status: "rejected" });
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    toast({ title: "Dismissed", description: "Removed from the review queue." });
  };

  const handleSend = async (item: QueueItem) => {
    setSendingId(item.id);
    try {
      await sendJobApplication({
        to_email: item.recruiterEmail,
        to_name: item.recruiterName,
        subject: item.subject,
        message: item.body,
      });

      const sentAt = new Date().toISOString();
      updateQueueItem({ ...item, status: "sent", sentAt });
      // Mirror into the sent-history table so it shows under Job Applications.
      saveJobApplication({
        id: generateId(),
        recruiterEmail: item.recruiterEmail,
        recruiterName: item.recruiterName,
        company: item.company,
        position: item.position,
        subject: item.subject,
        body: item.body,
        contextRaw: item.postText,
        status: "sent",
        createdAt: sentAt,
        sentAt,
      });

      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast({ title: "Application sent", description: `Emailed ${item.recruiterEmail}.` });
    } catch (e: any) {
      toast({
        title: "Failed to send",
        description: e?.message || "Check the recruiter email and EmailJS template.",
        variant: "destructive",
      });
    } finally {
      setSendingId(null);
      setConfirmItem(null);
    }
  };

  const canSend = (item: QueueItem) =>
    !!item.recruiterEmail.trim() && !!item.subject.trim() && !!item.body.trim();

  return (
    <section id="review-queue" className="py-16">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between gap-4">
          <SectionHeading title="Review Queue" subtitle="AI-screened LinkedIn opportunities awaiting your approval" />
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-8">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading queue…
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground py-10 text-center">
            <Inbox className="h-8 w-8" />
            <p>Nothing to review yet.</p>
            <p className="text-sm">Capture posts from your LinkedIn feed with the browser extension — good fits show up here.</p>
          </div>
        ) : (
          <div className="space-y-6 mt-6">
            {items.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-border bg-card p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">
                      {item.position || "Opportunity"}
                      {item.company ? ` · ${item.company}` : ""}
                    </div>
                    {item.reason && (
                      <p className="text-sm text-muted-foreground mt-1">{item.reason}</p>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${scoreColor(item.fitScore)}`}>
                    Fit {item.fitScore}
                  </span>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Original LinkedIn post
                  </p>
                  <LinkedInPostCard
                    text={item.postText}
                    authorName={item.recruiterName || item.company}
                    headline={
                      [item.company, item.position].filter(Boolean).join(" · ") ||
                      "Recruiter · Hiring"
                    }
                    createdAt={item.createdAt}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Recruiter email</Label>
                    <Input
                      value={item.recruiterEmail}
                      onChange={(e) => updateField(item.id, "recruiterEmail", e.target.value)}
                      placeholder="No email in post — add one to send"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Recruiter name</Label>
                    <Input
                      value={item.recruiterName}
                      onChange={(e) => updateField(item.id, "recruiterName", e.target.value)}
                      placeholder="Hiring team"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Subject</Label>
                  <Input
                    value={item.subject}
                    onChange={(e) => updateField(item.id, "subject", e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label>Email body</Label>
                  <Textarea
                    rows={8}
                    value={item.body}
                    onChange={(e) => updateField(item.id, "body", e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" onClick={() => handleReject(item)} disabled={sendingId === item.id}>
                    <X className="h-4 w-4 mr-2" /> Dismiss
                  </Button>
                  <Button
                    onClick={() => setConfirmItem(item)}
                    disabled={!canSend(item) || sendingId === item.id}
                  >
                    {sendingId === item.id ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4 mr-2" />
                    )}
                    Approve &amp; Send
                  </Button>
                </div>
                {!canSend(item) && (
                  <p className="text-xs text-amber-500 text-right">
                    Add a recruiter email above to enable sending.
                  </p>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <AlertDialog open={!!confirmItem} onOpenChange={(o) => !o && setConfirmItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this application?</AlertDialogTitle>
            <AlertDialogDescription>
              This will email <strong className="font-semibold">{confirmItem?.recruiterEmail}</strong> from
              your account. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmItem && handleSend(confirmItem)}>
              Send now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

export default ReviewQueueSection;
