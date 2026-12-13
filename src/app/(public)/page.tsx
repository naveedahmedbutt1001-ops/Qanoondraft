import Link from "next/link";
import {
  ArrowRight, Check, ClipboardList, Download, FileSearch, Languages, Layers, MousePointerClick,
  RefreshCw, Save, ShieldCheck, Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/primitives";
import { iconFor } from "@/components/icons";
import { INITIAL_CATALOGUE } from "@/lib/catalog/initial-catalogue";
import { getSiteSettings, priceLabel } from "@/lib/settings";

const STEPS = [
  { icon: MousePointerClick, title: "Choose your document", text: "Pick from powers of attorney, affidavits, agreements, notices and more." },
  { icon: ClipboardList, title: "Complete the guided form", text: "Answer plain-language questions. Only the fields your document needs are shown." },
  { icon: FileSearch, title: "Review your draft", text: "Check every detail on a review screen and go back to change anything." },
  { icon: Download, title: "Download in English or Urdu", text: "Get an editable Word file or a PDF, in either language." },
];

const WHY = [
  { icon: Layers, title: "Simple guided drafting", text: "Step-by-step forms with clear validation for CNICs, dates and phone numbers." },
  { icon: ShieldCheck, title: "Pakistani legal templates", text: "Templates are published only after review by a qualified Pakistani legal professional." },
  { icon: Languages, title: "English and Urdu", text: "Properly typeset right-to-left Urdu, maintained alongside the English text." },
  { icon: Save, title: "Save and reuse", text: "Save drafts, come back later, and duplicate past documents for new ones." },
  { icon: RefreshCw, title: "Professionally structured", text: "Numbered clauses, defined parties, signature and witness sections." },
  { icon: Wallet, title: "One monthly price", text: "Full library access for one low monthly price. Cancel any time." },
];

const FAQS = [
  ["How does the platform work?", "Choose a document, answer a guided form, review your answers and download the draft. Your documents are saved to your account."],
  ["Can I create documents in Urdu?", "Yes. Each published template has an English and an Urdu version, maintained and reviewed separately — not machine-translated."],
  ["Are the templates designed for Pakistan?", "Yes. Each template records its jurisdiction and is reviewed by a qualified Pakistani legal professional before it is published. Documents still awaiting review are marked \"Coming soon\"."],
  ["Can I edit downloaded documents?", "Yes. The Word (DOCX) download is fully editable. PDFs are text-based for printing and sharing."],
  ["Can I save my drafts?", "Yes. Forms save as you go, so you can continue later from Saved Drafts."],
  ["Is a lawyer's review still required?", "We recommend it. The platform provides drafting assistance and does not replace advice on your specific circumstances. Many documents also need stamp paper, attestation, notarisation or registration."],
  ["What happens when my subscription expires?", "You can still view and download documents you created, but you cannot generate new ones until you renew."],
  ["Can I cancel my subscription?", "Yes, at any time. You keep access until the end of the period you have paid for."],
];

export default async function HomePage() {
  const { plan, plans } = await getSiteSettings();
  const cheapest = plans.filter((p) => p.scope !== "all").sort((a, b) => a.price_minor - b.price_minor)[0];
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div aria-hidden className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_1px_1px,#fff_1px,transparent_0)] [background-size:22px_22px]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 md:grid-cols-[1.15fr_1fr] md:py-28">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold-500/40 px-3 py-1 text-xs text-gold-500">English · <span lang="ur" className="leading-none">اردو</span></p>
            <h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Pakistan&apos;s Legal Documents, Drafted in Minutes.</h1>
            <p className="mt-5 max-w-xl text-lg text-navy-100/85">
              Create professionally structured legal documents in English and Urdu. Choose your document, complete a simple guided form, and download your draft in just a few clicks.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="gold" size="lg"><Link href="/register">Get Started <ArrowRight /></Link></Button>
              <Button asChild size="lg" className="border border-white/25 bg-transparent hover:bg-white/10"><Link href="/documents">Explore Documents</Link></Button>
            </div>
          </div>
          <DocumentMock />
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <SectionTitle eyebrow="How it works" title="Four steps from blank page to draft" />
        <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Card className="h-full"><CardBody>
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg bg-navy-50 text-navy-900"><s.icon className="size-5" /></span>
                  <span className="font-serif text-3xl text-gold-500/70">{i + 1}</span>
                </div>
                <h3 className="mt-5 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted">{s.text}</p>
              </CardBody></Card>
            </li>
          ))}
        </ol>
      </section>

      {/* Categories */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Document library" title="Built around the documents Pakistanis actually need" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {INITIAL_CATALOGUE.map((c) => {
              const Icon = iconFor(c.icon);
              return (
                <Link key={c.slug} href={`/documents?category=${c.slug}`} className="group">
                  <Card className="h-full transition-shadow group-hover:shadow-lg"><CardBody>
                    <Icon className="size-6 text-gold-600" />
                    <h3 className="mt-4 font-semibold text-navy-900">{c.en}</h3>
                    <p lang="ur" dir="rtl" className="text-sm text-muted">{c.ur}</p>
                    <p className="mt-2 text-sm text-muted">{c.blurb}</p>
                    <p className="mt-4 text-xs font-medium text-navy-700">{c.docs.length} documents →</p>
                  </CardBody></Card>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <SectionTitle eyebrow="Why QanoonDraft" title="Careful drafting, without the blank page" />
        <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.title} className="flex gap-4">
              <w.icon className="mt-0.5 size-5 shrink-0 text-gold-600" />
              <div><h3 className="font-semibold">{w.title}</h3><p className="mt-1 text-sm text-muted">{w.text}</p></div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="bg-navy-50">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Pricing" title="One plan. Every published document." />
          <Card className="mx-auto mt-12 max-w-md"><CardBody className="p-8">
            <p className="text-sm font-medium text-gold-600">{plan.name}</p>
            <p className="mt-2 font-serif text-5xl text-navy-900">{priceLabel(plan)}<span className="font-sans text-base text-muted"> / month</span></p>
            {cheapest && <p className="mt-2 text-sm text-muted">Only need one kind of document? Category plans from {priceLabel(cheapest)}/month.</p>}
            <ul className="mt-6 space-y-3 text-sm">
              {(plan.features.length ? plan.features : ["Every document in the library once it is published", "English and Urdu versions", "Editable DOCX and print-ready PDF downloads", "Saved drafts and full document history", "Cancel any time — access continues to the end of your paid month"]).map((f) => (
                <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />{f}</li>
              ))}
            </ul>
            <Button asChild className="mt-8 w-full" size="lg"><Link href="/register?next=/subscription">Subscribe Now</Link></Button>
            <p className="mt-3 text-center text-xs text-muted">Prices in Pakistani rupees.</p>
          </CardBody></Card>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <SectionTitle eyebrow="FAQs" title="Questions people ask" />
        <div className="mt-10 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
          {FAQS.map(([q, a]) => (
            <details key={q} className="group px-6 py-4 open:bg-navy-50/40">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
                {q}<span className="ml-4 text-gold-600 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-gold-600">{eyebrow}</p>
      <h2 className="mt-3 font-serif text-3xl tracking-tight text-navy-900 sm:text-4xl">{title}</h2>
    </div>
  );
}

/** Decorative bilingual document preview in the hero. */
function DocumentMock() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-sm">
      <div className="absolute -right-4 top-6 h-full w-full rotate-3 rounded-xl bg-white/10" />
      <div className="relative rounded-xl bg-white p-7 text-ink shadow-2xl">
        <p className="text-center font-serif text-sm font-semibold uppercase tracking-[0.18em]">Special Power of Attorney</p>
        <p lang="ur" dir="rtl" className="mt-1 text-center text-sm text-muted">خصوصی مختار نامہ</p>
        <div className="mt-5 space-y-2">
          {[100, 92, 96, 70].map((w, i) => <div key={i} className="h-2 rounded bg-navy-100" style={{ width: `${w}%` }} />)}
        </div>
        <div className="mt-5 space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="flex gap-2"><span className="text-xs font-semibold">{n}.</span>
              <div className="flex-1 space-y-1.5"><div className="h-2 rounded bg-navy-100" /><div className="h-2 w-4/5 rounded bg-navy-100" /></div></div>
          ))}
        </div>
        <div className="mt-7 flex justify-between text-[10px] text-muted">
          <div><div className="mb-1 h-px w-24 bg-ink/40" />Principal</div>
          <div><div className="mb-1 h-px w-24 bg-ink/40" />Attorney</div>
        </div>
      </div>
    </div>
  );
}
