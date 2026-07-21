// The recruiter-email body is authored with light markdown — **bold** for
// emphasis and "- " for bullets — so the ADMIN PREVIEW can render it as a rich,
// Georgia-serif email. But the email is SENT as clean plain text: the EmailJS
// template escapes HTML ({{message}}), so any markers would show up literally in
// the recruiter's inbox. These helpers bridge the two representations.

// Convert one line of markup to clean plain text: drop **bold** markers and
// normalise a leading bullet ("-", "*", "•") to "• ".
const lineToPlain = (line: string): string => {
  const bullet = line.match(/^(\s*)[-*•]\s+(.*)$/);
  const text = bullet ? `• ${bullet[2]}` : line;
  return text.replace(/\*\*(.+?)\*\*/g, "$1");
};

// Full body → clean plain text ready to email. Bold markers removed, bullets
// normalised, and runs of blank lines collapsed.
export const toPlainText = (body: string): string =>
  body
    .split("\n")
    .map(lineToPlain)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
