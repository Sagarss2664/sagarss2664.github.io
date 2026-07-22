import { useState } from "react";
import { ThumbsUp, MessageSquare, Repeat2, Send, Globe } from "lucide-react";

interface LinkedInPostCardProps {
  /** Raw scraped post text. */
  text: string;
  /** Best guess at who posted it (recruiter name), used for the byline. */
  authorName?: string;
  /** Company / headline shown under the name. */
  headline?: string;
  /** ISO timestamp of when we captured it — rendered as a relative age. */
  createdAt?: string;
}

// LinkedIn-style relative age: "Just now", "5m", "3h", "2d", "4w", "3mo".
const relativeTime = (iso?: string): string => {
  if (!iso) return "Recently";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Recently";
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  return `${Math.floor(days / 30)}mo`;
};

const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "in";

// Split text into plain runs and highlightable tokens (#hashtag, @mention, URL),
// keeping everything else verbatim so a whitespace-pre-wrap container preserves
// the original line breaks.
const renderRichText = (text: string) =>
  text.split(/(#[\w-]+|@[\w.-]+|https?:\/\/[^\s]+)/g).map((tok, i) => {
    if (/^[#@]/.test(tok)) {
      return (
        <span key={i} className="font-medium text-[#0a66c2]">
          {tok}
        </span>
      );
    }
    if (/^https?:\/\//.test(tok)) {
      return (
        <a
          key={i}
          href={tok}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-[#0a66c2] hover:underline"
        >
          {tok}
        </a>
      );
    }
    return <span key={i}>{tok}</span>;
  });

const LinkedInPostCard: React.FC<LinkedInPostCardProps> = ({
  text,
  authorName,
  headline,
  createdAt,
}) => {
  const [expanded, setExpanded] = useState(false);
  const clean = (text || "").trim();
  const long = clean.length > 280 || clean.split("\n").length > 6;
  const name = (authorName || "").trim() || "LinkedIn member";

  const actions = [
    { icon: ThumbsUp, label: "Like" },
    { icon: MessageSquare, label: "Comment" },
    { icon: Repeat2, label: "Repost" },
    { icon: Send, label: "Send" },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {/* Author header */}
      <div className="flex items-start gap-3 p-4 pb-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#0a66c2] text-base font-semibold text-white">
          {initials(name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold leading-tight text-foreground">{name}</div>
          {headline && (
            <div className="truncate text-xs text-muted-foreground">{headline}</div>
          )}
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <span>{relativeTime(createdAt)}</span>
            <span aria-hidden>·</span>
            <Globe className="h-3 w-3" />
          </div>
        </div>
        {/* LinkedIn logo */}
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-[#0a66c2] text-[13px] font-bold leading-none text-white">
          in
        </span>
      </div>

      {/* Post body */}
      <div className="px-4 pb-3">
        <div className="relative">
          <div
            className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground ${
              expanded ? "" : "max-h-36 overflow-hidden"
            }`}
          >
            {renderRichText(clean)}
          </div>
          {!expanded && long && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card to-transparent" />
          )}
        </div>
        {long && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            {expanded ? "See less" : "…see more"}
          </button>
        )}
      </div>

      {/* Faux engagement bar — completes the LinkedIn look (non-interactive) */}
      <div className="flex items-center justify-around border-t border-border px-2 py-1">
        {actions.map(({ icon: Icon, label }) => (
          <span
            key={label}
            className="flex items-center gap-1.5 rounded px-2 py-2 text-xs font-medium text-muted-foreground"
          >
            <Icon className="h-4 w-4" />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
};

export default LinkedInPostCard;
