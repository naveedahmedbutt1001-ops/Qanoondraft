import "server-only";
import { logger } from "@/lib/logger";

/**
 * Transactional email. Provider: Resend (https://resend.com) via its REST API,
 * selected with EMAIL_PROVIDER=resend. With EMAIL_PROVIDER=log (default in
 * development) messages are written to the server log instead of being sent,
 * so the review flow can be exercised end to end without an email account.
 */
export interface EmailAttachment { filename: string; content: Uint8Array }
export interface EmailMessage { to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: EmailAttachment[] }

export async function sendEmail(msg: EmailMessage): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const provider = process.env.EMAIL_PROVIDER ?? "log";
  if (provider === "log") {
    logger.info("email.logged_not_sent", { to: msg.to, subject: msg.subject, attachments: msg.attachments?.map((a) => a.filename) });
    if (process.env.NODE_ENV !== "production") console.log(`\n--- EMAIL (not sent) ---\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n------------------------\n`);
    return { ok: true };
  }
  if (provider !== "resend") return { ok: false, error: `Unknown EMAIL_PROVIDER ${provider}` };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { ok: false, error: "RESEND_API_KEY and EMAIL_FROM must be set" };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text,
        reply_to: msg.replyTo,
        attachments: msg.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false, error: body.message ?? `Resend ${res.status}` };
    return { ok: true, id: body.id };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Simple branded HTML wrapper; content is escaped by the callers' use of esc(). */
function layout(body: string) {
  return `<!doctype html><html><body style="margin:0;background:#F8F9FB;font-family:Arial,Helvetica,sans-serif;color:#252A32">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E3E6EB;border-radius:12px">
<tr><td style="background:#142B45;color:#fff;padding:16px 24px;border-radius:12px 12px 0 0;font-weight:bold">QanoonDraft</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:16px 24px;font-size:12px;color:#5B6472;border-top:1px solid #E3E6EB">QanoonDraft provides automated drafting assistance and does not give legal advice.</td></tr>
</table></td></tr></table></body></html>`;
}
const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#142B45;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;

export function lawyerRequestEmail(p: { lawyerName: string; clientName: string; documentTitle: string; link: string; expires: string; message?: string | null }) {
  const subject = `Review request: ${p.documentTitle} (from ${p.clientName})`;
  const text = `Dear ${p.lawyerName},

${p.clientName} has asked you to review a draft legal document prepared on QanoonDraft: "${p.documentTitle}".
${p.message ? `\nTheir message: ${p.message}\n` : ""}
The draft is attached. Open this secure link to edit the wording, highlight and comment, then Approve or Request a revision (no account needed). Your wording changes are applied to your client's document automatically:
${p.link}

The link expires on ${p.expires}. The draft was generated from a template that has not been reviewed by a lawyer on the platform's behalf.

QanoonDraft`;
  const html = layout(`<p>Dear ${esc(p.lawyerName)},</p>
<p><strong>${esc(p.clientName)}</strong> has asked you to review a draft legal document prepared on QanoonDraft: <strong>${esc(p.documentTitle)}</strong>.</p>
${p.message ? `<p style="background:#F1F4F8;padding:12px;border-radius:8px">“${esc(p.message)}”</p>` : ""}
<p>The draft is attached. Open the secure link below to review it online: you can <strong>edit the wording</strong> directly, <strong>highlight</strong> text and <strong>add comments</strong>, then <strong>Approve</strong> it or <strong>Request a revision</strong>. Your wording changes are applied to your client's document automatically. No account or sign-up is needed.</p>
${button(p.link, "Review the draft")}
<p style="font-size:13px;color:#5B6472">This link expires on ${esc(p.expires)}. The draft was generated from a template that has not been reviewed by a lawyer on the platform's behalf. If you weren't expecting this, you can ignore this email.</p>`);
  return { subject, text, html };
}

export function reviewDecisionEmail(p: {
  userName: string; lawyerName: string; documentTitle: string; decision: "approved" | "changes_requested";
  comments?: string | null; changes?: number; annotations?: { quote: string; note: string }[]; link: string;
}) {
  const approved = p.decision === "approved";
  const subject = approved ? `Approved by ${p.lawyerName}: ${p.documentTitle}` : `Revision requested by ${p.lawyerName}: ${p.documentTitle}`;
  const changeLine = p.changes ? `${p.lawyerName} changed the wording in ${p.changes} place${p.changes > 1 ? "s" : ""}. These changes have already been applied to your document; you can see each one, and restore the original wording, on the document page.` : "";
  const notes = p.annotations ?? [];
  const text = `Dear ${p.userName},

${p.lawyerName} has ${approved ? "APPROVED" : "REQUESTED A REVISION OF"} your draft "${p.documentTitle}".
${changeLine ? `\n${changeLine}\n` : ""}${p.comments ? `\nNotes:\n${p.comments}\n` : ""}${notes.length ? `\nComments on the text:\n${notes.map((a) => `- "${a.quote}": ${a.note}`).join("\n")}\n` : ""}
View it here: ${p.link}

QanoonDraft`;
  const html = layout(`<p>Dear ${esc(p.userName)},</p>
<p><strong>${esc(p.lawyerName)}</strong> has <strong style="color:${approved ? "#047857" : "#B45309"}">${approved ? "approved" : "requested a revision of"}</strong> your draft <strong>${esc(p.documentTitle)}</strong>.</p>
${changeLine ? `<p>${esc(changeLine)}</p>` : ""}
${p.comments ? `<p style="margin:0 0 4px;font-weight:600">Notes</p><p style="background:#F1F4F8;padding:12px;border-radius:8px;white-space:pre-wrap">${esc(p.comments)}</p>` : ""}
${notes.length ? `<p style="margin:12px 0 4px;font-weight:600">Comments on the text</p><ul style="padding-left:18px">${notes.map((a) => `<li style="margin-bottom:6px"><span style="background:#FEF3C7">“${esc(a.quote)}”</span> — ${esc(a.note)}</li>`).join("")}</ul>` : ""}
${button(p.link, "View document")}`);
  return { subject, text, html };
}
