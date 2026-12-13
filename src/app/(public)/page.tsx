import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroDemo } from "@/components/site/hero-demo";
import { INITIAL_CATALOGUE } from "@/lib/catalog/initial-catalogue";
import { getPublicPaidReview, getSiteSettings, priceLabel } from "@/lib/settings";
import { formatPkr } from "@/lib/utils";

const TOTAL_DOCS = INITIAL_CATALOGUE.reduce((n, c) => n + c.docs.length, 0);

/** Who it's for, and the documents each group reaches for first. */
const AUDIENCES: { who: string; what: string; docs: [string, string][] }[] = [
  { who: "Individuals and families", what: "Rent a house, prove where you live, settle a family matter.",
    docs: [["Rent agreement", "Residential Rent"], ["Affidavit", "General Affidavit"], ["Declaration of heirs", "Declaration of Heirs"]] },
  { who: "Overseas Pakistanis", what: "Give someone authority at home and get the attested copy posted to them.",
    docs: [["Overseas power of attorney", "Overseas Pakistani"], ["Property power of attorney", "Power of Attorney for Property"]] },
  { who: "Property agents", what: "Bayana, sale and possession papers for every deal, in both languages.",
    docs: [["Agreement to sell", "Agreement to Sell"], ["Bayana agreement", "Bayana"], ["Possession agreement", "Possession"]] },
  { who: "Small businesses", what: "Agreements and notices without waiting on a lawyer's first draft.",
    docs: [["Partnership agreement", "Partnership Agreement"], ["NDA", "Non-Disclosure"], ["Recovery notice", "Recovery of Money"]] },
  { who: "Lawyers and law firms", what: "A clean first draft in English and Urdu in minutes, then edit it in Word.",
    docs: [["Bail application", "Bail Application"], ["Civil suit", "Civil Suit"], ["Stay order", "Stay Order"]] },
];

const STEPS = [
  ["Choose a document", `${TOTAL_DOCS} documents across powers of attorney, affidavits, property, business, family and court.`],
  ["Answer plain questions", "Only what your document needs. CNICs, dates and amounts are checked as you type."],
  ["Check it in both languages", "Names and places are written in Urdu for you; correct any spelling before you finish."],
  ["Print or download", "Word or PDF, laid out for stamp paper with room for signatures, witnesses and thumb impressions."],
] as const;

const FAQS: [string, string][] = [
  ["Who writes the templates?", "Our team drafts every template for Pakistani law and practice, in English and Urdu. They are drafting templates: unless you choose a review, no lawyer has checked your particular document, so read it carefully and have important documents reviewed."],
  ["Will my name appear in Urdu in the Urdu version?", "Yes. Names, places and addresses you type in English are written in Urdu script automatically, and you can correct any spelling before generating. CNIC and phone numbers stay exactly as you typed them."],
  ["Can I print it on stamp paper?", "Yes. Documents are laid out for Legal or A4 stamp paper: page 1 starts below the printed stamp, and the margins leave room for binding and attestation stamps. You can also print on plain paper."],
  ["What does the lawyer review include?", "One of our lawyers corrects the wording and comments on your draft. You can add attestation by a notary public or a gazetted officer and have the hard copy, on stamp paper, posted to you anywhere in Pakistan."],
  ["Can I send it to my own lawyer instead?", "Yes, free. Enter their email; they get a secure link, can edit the wording and comment, then approve it or ask for changes. They don't need an account."],
  ["Can I edit the downloaded document?", "Yes. The Word file is fully editable. PDFs are for printing and sharing."],
  ["What happens when my subscription ends?", "You can still open and download everything you created. You need an active plan to create new documents."],
  ["Is this legal advice?", "No. QanoonDraft is a drafting tool. Many documents also need stamp duty, attestation or registration; ask a lawyer if your situation is unusual."],
];

export default async function HomePage() {
  const [{ plan, plans }, review] = await Promise.all([getSiteSettings(), getPublicPaidReview()]);
  const categoryPlans = plans.filter((p) => p.scope !== "all").sort((a, b) => a.price_minor - b.price_minor);
  const fullPackage = review ? review.reviewMinor + review.attestMinor + review.deliveryMinor : 0;

  return (
    <>
      {/* Hero: the product itself, working */}
      <section className="overflow-hidden bg-navy-900 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 md:grid-cols-[1fr_1.05fr] md:pb-24 md:pt-20">
          <div>
            <h1 className="text-[2.6rem] font-semibold leading-[1.05] sm:text-6xl">Legal documents for Pakistan, ready for stamp paper.</h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-navy-100/85">
              Answer a few questions and get your document in English and Urdu, with names written in Urdu for you. Print it yourself, send it to your lawyer, or let ours review, attest and post it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="light" size="lg"><Link href="/register">Start a document</Link></Button>
              <Button asChild size="lg" className="border border-white/25 bg-transparent hover:bg-white/10"><Link href="/documents">Browse {TOTAL_DOCS} documents</Link></Button>
            </div>
            <p lang="ur" dir="rtl" className="mt-10 text-start text-lg leading-loose text-navy-100/70 md:text-left">قانونی دستاویزات، انگریزی اور اردو میں</p>
          </div>
          <HeroDemo />
        </div>
      </section>

      {/* Who it's for */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-semibold text-navy-900 sm:text-4xl">The documents people in Pakistan need, without the blank page</h2>
        <dl className="mt-10 divide-y divide-line border-y border-line">
          {AUDIENCES.map((a) => (
            <div key={a.who} className="grid gap-2 py-6 md:grid-cols-[15rem_1fr_auto] md:items-baseline md:gap-8">
              <dt className="text-lg font-semibold text-navy-900">{a.who}</dt>
              <dd className="text-muted">{a.what}</dd>
              <dd className="flex flex-wrap gap-2">
                {a.docs.map(([label, q]) => (
                  <Link key={q} href={`/documents?q=${encodeURIComponent(q)}`}
                    className="rounded-full border border-line bg-white px-3 py-1 text-sm text-navy-800 hover:border-navy-700">{label}</Link>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How it works: a real sequence */}
      <section id="how-it-works" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-semibold text-navy-900 sm:text-4xl">From questions to a printed document</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-4 md:gap-6">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="relative md:pt-8">
                <span aria-hidden className="absolute left-0 right-0 top-3 hidden h-px bg-line md:block" />
                <span className="relative grid size-7 place-items-center rounded-full bg-navy-900 text-sm font-semibold text-white md:absolute md:top-0">{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 md:mt-3">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Three ways to finish */}
      <section id="lawyer-review" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-semibold text-navy-900 sm:text-4xl">Finish it your way</h2>
        <p className="mt-3 max-w-2xl text-muted">Every document ends with the same choice. Legal review is optional, and you can print as soon as you&apos;re happy.</p>
        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
          <Way title="Review it yourself" price="Included" text="Read the draft side by side with your answers, then print or download it in English or Urdu." />
          <Way title="Send it to your lawyer" price="Free" text="Your lawyer gets a secure link, edits the wording, comments, and approves it or asks for changes. No account needed." />
          <Way accent title="Our lawyer, attested and posted" price={review?.enabled ? `From ${formatPkr(review.reviewMinor)}` : "Coming soon"}
            text={`A qualified lawyer reviews it within ${review?.turnaroundText ?? "24–48 hours"}. Add attestation by a notary public or gazetted officer, and we post the hard copy on stamp paper anywhere in Pakistan.`}
            note={review?.enabled && fullPackage ? `Full package ${formatPkr(fullPackage)}, stamp paper up to ${formatPkr(review.stampIncludedMinor)} and delivery included.` : undefined} />
        </div>
      </section>

      {/* Library */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold text-navy-900 sm:text-4xl">{TOTAL_DOCS} documents in eight areas</h2>
            <Link href="/documents" className="text-[15px] font-medium text-navy-800 underline-offset-4 hover:underline">See the full library</Link>
          </div>
          <ul className="mt-10 grid gap-x-10 sm:grid-cols-2">
            {INITIAL_CATALOGUE.map((c) => (
              <li key={c.slug} className="border-b border-line">
                <Link href={`/documents?category=${c.slug}`} className="group flex items-baseline justify-between gap-4 py-4">
                  <span>
                    <span className="font-semibold text-navy-900 group-hover:underline">{c.en}</span>
                    <span className="mt-0.5 block text-sm text-muted">{c.blurb}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span lang="ur" dir="rtl" className="block text-sm leading-loose text-navy-800">{c.ur}</span>
                    <span className="text-xs text-muted">{c.docs.length} documents</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-3xl font-semibold text-navy-900 sm:text-4xl">Pricing</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <div className="rounded-2xl bg-navy-900 p-8 text-white">
            <p className="text-navy-100/80">{plan.name}</p>
            <p className="mt-2 text-5xl font-semibold">{priceLabel(plan)}<span className="text-lg font-normal text-navy-100/70"> a month</span></p>
            <ul className="mt-6 space-y-2.5 text-[15px]">
              {(plan.features.length ? plan.features : [`All ${TOTAL_DOCS} documents`, "English and Urdu versions", "Word and PDF, laid out for stamp paper", "Send to your own lawyer for free", "Cancel any time; access runs to the end of the month"]).map((f) => (
                <li key={f} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-gold-300" />{f}</li>
              ))}
            </ul>
            <Button asChild variant="light" size="lg" className="mt-8"><Link href="/register?next=/subscription">Subscribe</Link></Button>
          </div>
          <div className="space-y-4">
            {categoryPlans.length > 0 && (
              <div className="rounded-2xl border border-line bg-white p-6">
                <p className="font-semibold text-navy-900">Only need one kind of document?</p>
                <ul className="mt-3 divide-y divide-line text-[15px]">
                  {categoryPlans.slice(0, 4).map((p) => (
                    <li key={p.code} className="flex items-baseline justify-between gap-4 py-2.5">
                      <span>{p.name}<span className="block text-sm text-muted">{p.scope === "choose" ? `Pick ${p.choose_count === 1 ? "any one area" : `any ${p.choose_count} areas`}` : p.categories.map((c) => c.name_en).join(", ")}</span></span>
                      <span className="whitespace-nowrap font-semibold text-navy-900">{priceLabel(p)}<span className="text-sm font-normal text-muted">/mo</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {review?.enabled && (
              <div className="rounded-2xl border border-gold-100 bg-gold-100/50 p-6">
                <p className="font-semibold text-navy-900">Lawyer review, per document</p>
                <ul className="mt-3 space-y-1.5 text-[15px]">
                  <li className="flex justify-between gap-4"><span>Review by our lawyer</span><span className="font-semibold">{formatPkr(review.reviewMinor)}</span></li>
                  {review.attestMinor > 0 && <li className="flex justify-between gap-4"><span>Attestation (notary or gazetted officer)</span><span className="font-semibold">+ {formatPkr(review.attestMinor)}</span></li>}
                  {review.deliveryMinor > 0 && <li className="flex justify-between gap-4"><span>Stamp paper and posting in Pakistan</span><span className="font-semibold">+ {formatPkr(review.deliveryMinor)}</span></li>}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-[1fr_2fr]">
          <h2 className="text-3xl font-semibold text-navy-900 sm:text-4xl">Questions</h2>
          <div className="divide-y divide-line border-y border-line">
            {FAQS.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium text-navy-900">
                  {q}<span aria-hidden className="text-xl text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-prose leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Closing */}
      <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6">
        <h2 className="text-3xl font-semibold text-navy-900 sm:text-4xl">Your next document takes about ten minutes.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><Link href="/register">Start a document</Link></Button>
          <Button asChild variant="outline" size="lg"><Link href="/documents">Browse the library</Link></Button>
        </div>
      </section>
    </>
  );
}

function Way({ title, price, text, note, accent }: { title: string; price: string; text: string; note?: string; accent?: boolean }) {
  return (
    <div className={accent ? "bg-navy-900 p-7 text-white" : "bg-white p-7"}>
      <p className={accent ? "text-sm text-gold-300" : "text-sm text-muted"}>{price}</p>
      <h3 className={`mt-1 text-xl font-semibold ${accent ? "" : "text-navy-900"}`}>{title}</h3>
      <p className={`mt-3 leading-relaxed ${accent ? "text-navy-100/85" : "text-muted"}`}>{text}</p>
      {note && <p className="mt-4 text-sm text-gold-300">{note}</p>}
    </div>
  );
}
