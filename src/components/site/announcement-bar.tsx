"use client";
import { useEffect, useState } from "react";
import { Info, CheckCircle2, AlertTriangle, Megaphone, X } from "lucide-react";
import type { Announcement } from "@/lib/settings";
import { cn } from "@/lib/utils";

const TONES = {
  info: { cls: "bg-navy-900 text-white", Icon: Info },
  success: { cls: "bg-emerald-700 text-white", Icon: CheckCircle2 },
  warning: { cls: "bg-amber-100 text-amber-950 border-b border-amber-300", Icon: AlertTriangle },
  urgent: { cls: "bg-red-700 text-white", Icon: Megaphone },
} as const;

/** Small stable hash so a NEW message shows again after an old one was dismissed. */
const keyOf = (a: Announcement) => {
  let h = 0;
  for (const ch of a.text_en + (a.text_ur ?? "")) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `qd-announcement-dismissed:${h}`;
};

export function AnnouncementBar({ a, preview = false }: { a: Announcement; preview?: boolean }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (preview || a.dismissible === false) return;
    try { if (window.localStorage.getItem(keyOf(a)) === "1") setHidden(true); } catch { /* storage unavailable */ }
  }, [a, preview]);
  if (hidden) return null;
  const { cls, Icon } = TONES[a.tone] ?? TONES.info;
  const safeLink = a.link_url && /^(https?:\/\/|\/)/.test(a.link_url) ? a.link_url : undefined;

  return (
    <div role="status" className={cn("relative w-full px-10 py-2.5 text-center text-sm", cls)}>
      <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <Icon className="size-4 shrink-0" aria-hidden />
        <span>{a.text_en}</span>
        {a.text_ur && <span lang="ur" dir="rtl" className="font-urdu">{a.text_ur}</span>}
        {safeLink && (
          <a href={safeLink} className="font-semibold underline underline-offset-2" {...(safeLink.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {a.link_label || "Learn more"}
          </a>
        )}
      </span>
      {a.dismissible !== false && (
        <button type="button" aria-label="Dismiss announcement" className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 opacity-80 hover:opacity-100"
          onClick={() => { setHidden(true); if (!preview) { try { window.localStorage.setItem(keyOf(a), "1"); } catch { /* ignore */ } } }}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
