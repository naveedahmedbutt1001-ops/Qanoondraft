import { headers } from "next/headers";
import { CheckCircle2, Clock, FileDown, FileText, XCircle } from "lucide-react";
import { lawyerView } from "@/lib/documents/lawyer-review";
import { rateLimit } from "@/lib/rate-limit";
import { Logo } from "@/components/site/site-chrome";
import { Alert, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { LawyerEditor, renderMarks } from "@/components/review/lawyer-editor";
import type { Annotation } from "@/lib/review/edits";
import { cn } from "@/lib/utils";
import { saveLawyerWorkAction, submitLawyerDecision } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review a draft", robots: { index: false, follow: false } };

/**
 * Public page for the user's lawyer. No account: access is the secret token
 * in the emailed link (hashed in the database, expiring, revocable).
 */
export default async function LawyerReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const allowed = await rateLimit(`lawyer-view:${ip}`, 60, 600);
  const view = allowed ? await lawyerView(token) : null;

  return (
    <div className="min-h-dvh bg-paper">
      <header className="bg-navy-900 px-4 py-4 sm:px-8"><Logo light /></header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
        {!allowed ? <Alert tone="error">Too many requests. Please try again in a few minutes.</Alert>
        : !view ? (
          <Card><CardBody className="py-12 text-center">
            <XCircle className="mx-auto size-10 text-red-600" />
            <h1 className="mt-4 font-serif text-2xl text-navy-900">This review link is not valid</h1>
            <p className="mt-2 text-sm text-muted">Please check you opened the full link from the email, or ask your client to send a new request.</p>
          </CardBody></Card>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-muted">Review request for {view.link.lawyer_name}</p>
                <h1 className="font-serif text-3xl text-navy-900">{view.doc.title}</h1>
                <p className="mt-1 text-sm text-muted">Sent by {view.clientName} · {view.doc.language === "ur" ? "Urdu" : "English"} draft · link valid until {new Date(view.link.expires_at).toLocaleDateString("en-PK", { dateStyle: "long" })}</p>
              </div>
              {(view.state === "active" || view.state === "decided") && (
                <span className="flex gap-2">
                  <Button asChild size="sm" variant="outline"><a href={`/api/lawyer-review/${token}/download?format=pdf`}><FileDown />PDF</a></Button>
                  <Button asChild size="sm" variant="outline"><a href={`/api/lawyer-review/${token}/download?format=docx`}><FileText />Word</a></Button>
                </span>
              )}
            </div>
            {view.link.message && <p className="rounded-lg bg-navy-50 p-3 text-sm">Message from {view.clientName}: “{view.link.message}”</p>}

            {view.state === "expired" && <Alert tone="warning">This link has expired. Ask your client to send a new review request.</Alert>}
            {view.state === "revoked" && <Alert tone="warning">Your client has withdrawn this review request.</Alert>}

            {view.state === "active" && (
              <LawyerEditor token={token} blocks={view.blocks} dir={view.dir} initialWork={view.work} defaultName={view.link.lawyer_name}
                clientName={view.clientName} save={saveLawyerWorkAction} submit={submitLawyerDecision} />
            )}

            {view.state === "decided" && view.decision && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                <DecidedPaper blocks={view.blocks} dir={view.dir} annotations={(view.decision.annotations ?? []) as Annotation[]} />
                <aside>
                  <Card><CardBody>
                    <p className="flex items-center gap-2 font-semibold text-navy-900">
                      {view.decision.decision === "approved" ? <CheckCircle2 className="size-5 text-emerald-600" /> : <Clock className="size-5 text-amber-600" />}
                      {view.decision.decision === "approved" ? "You approved this draft" : "You requested a revision"}
                    </p>
                    <p className="mt-2 text-sm text-muted">
                      {(view.decision.edits ?? []).length} wording change(s) applied · {((view.decision.annotations ?? []) as Annotation[]).filter((a) => a.kind === "comment").length} comment(s)
                    </p>
                    {view.decision.comments && <p className="mt-3 whitespace-pre-wrap text-sm">{view.decision.comments}</p>}
                    <p className="mt-3 text-xs text-muted">Recorded {new Date(view.decision.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}. Your client has been notified.</p>
                  </CardBody></Card>
                </aside>
              </div>
            )}
            <p className="text-xs text-muted">The draft was produced with automated drafting assistance from a template that has not been reviewed by a lawyer on the platform&apos;s behalf.</p>
          </>
        )}
      </main>
    </div>
  );
}

function DecidedPaper({ blocks, dir, annotations }: { blocks: { kind: string; number?: number; text: string }[]; dir: "ltr" | "rtl"; annotations: Annotation[] }) {
  let n = 0;
  const numberOf = new Map(annotations.filter((a) => a.kind === "comment").map((a) => [a.id, ++n]));
  return (
    <div dir={dir} className={cn("rounded-sm bg-white px-6 py-10 text-[15px] leading-relaxed shadow-[0_2px_16px_rgba(20,43,69,0.12)] sm:px-14",
      dir === "rtl" ? "font-urdu text-[17px] leading-[2.3]" : "font-serif")}>
      {blocks.map((b, i) => (
        <p key={i} className={cn("mb-3 flex gap-2 whitespace-pre-wrap", b.kind === "title" && "justify-center text-xl font-bold", b.kind === "heading" && "justify-center font-semibold")}>
          {b.number !== undefined && <span>{b.number}.</span>}
          <span>{renderMarks(b.text, annotations.filter((a) => a.i === i), numberOf)}</span>
        </p>
      ))}
    </div>
  );
}
