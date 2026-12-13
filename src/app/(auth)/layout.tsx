import { Logo } from "@/components/site/site-chrome";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <Logo light urdu />
        <div className="max-w-md">
          <p className="text-3xl font-semibold leading-tight">Answer a few questions. Get your document in English and Urdu, ready for stamp paper.</p>
          <p lang="ur" dir="rtl" className="mt-6 text-xl leading-loose text-gold-300">قانونی دستاویزات، منٹوں میں تیار</p>
        </div>
        <p className="text-xs text-navy-100/60">Drafting help, not legal advice. Have important documents checked by a lawyer.</p>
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
