import { Logo } from "@/components/site/site-chrome";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <Logo light />
        <blockquote className="max-w-md">
          <p className="font-serif text-2xl leading-snug">Guided forms, reviewed templates, and properly typeset Urdu — for the documents you need most.</p>
          <p lang="ur" dir="rtl" className="mt-6 text-lg text-gold-500">قانونی دستاویزات، منٹوں میں تیار</p>
        </blockquote>
        <p className="text-xs text-navy-100/60">Drafting assistance only — not a substitute for legal advice.</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
          {children}
        </div>
      </div>
    </div>
  );
}
