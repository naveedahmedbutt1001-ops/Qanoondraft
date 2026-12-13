/** Lawyer-review emails: content, escaping, and the log provider. Run: npm run test:review */
import { test } from "node:test";
import assert from "node:assert/strict";
import { lawyerRequestEmail, reviewDecisionEmail, sendEmail } from "../src/lib/email";

test("lawyer request email has link, attachment note, expiry and escapes user text", () => {
  const m = lawyerRequestEmail({ lawyerName: "Adv. Sara <b>Malik</b>", clientName: "Ahmed", documentTitle: "Rent Agreement",
    link: "https://app.example.pk/lawyer-review/TOKEN", expires: "9 December 2026", message: "<script>alert(1)</script> please check" });
  assert.match(m.subject, /Review request: Rent Agreement/);
  assert.ok(m.html.includes("https://app.example.pk/lawyer-review/TOKEN"));
  assert.ok(m.text.includes("https://app.example.pk/lawyer-review/TOKEN"));
  assert.ok(!m.html.includes("<script>") && m.html.includes("&lt;script&gt;"), "message escaped");
  assert.ok(!m.html.includes("<b>Malik</b>"), "name escaped");
  assert.match(m.text, /No account|no account/i);
  assert.match(m.text, /9 December 2026/);
});

test("decision email says approved vs changes requested and includes comments", () => {
  const a = reviewDecisionEmail({ userName: "Ahmed", lawyerName: "Adv. Sara", documentTitle: "GPA", decision: "approved", link: "https://x/my-documents/1" });
  assert.match(a.subject, /^Approved by Adv\. Sara/);
  const c = reviewDecisionEmail({ userName: "Ahmed", lawyerName: "Adv. Sara", documentTitle: "GPA", decision: "changes_requested", comments: "Fix clause 3 & add witness", link: "https://x" });
  assert.match(c.subject, /^Revision requested/);
  assert.ok(c.html.includes("Fix clause 3 &amp; add witness") && c.text.includes("Fix clause 3 & add witness"));
  const d = reviewDecisionEmail({ userName: "Ahmed", lawyerName: "Adv. Sara", documentTitle: "GPA", decision: "changes_requested", changes: 2,
    annotations: [{ quote: "Ali <Raza>", note: "Add CNIC" }], link: "https://x" });
  assert.ok(d.text.includes("2 places") && d.text.includes('"Ali <Raza>": Add CNIC'), "changes and comments listed");
  assert.ok(d.html.includes("Ali &lt;Raza&gt;") && !d.html.includes("<Raza>"), "comment text escaped");
});

test("log provider does not send and reports success", async () => {
  process.env.EMAIL_PROVIDER = "log";
  const r = await sendEmail({ to: "lawyer@example.test", subject: "s", html: "<p>h</p>", text: "t" });
  assert.equal(r.ok, true);
});

test("resend provider refuses to run without credentials", async () => {
  process.env.EMAIL_PROVIDER = "resend"; delete process.env.RESEND_API_KEY;
  const r = await sendEmail({ to: "lawyer@example.test", subject: "s", html: "h", text: "t" });
  assert.equal(r.ok, false);
});
