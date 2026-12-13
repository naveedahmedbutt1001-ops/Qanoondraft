import {
  BadgeCheck, Briefcase, FileSignature, FileText, Home, Landmark, MailWarning, Stamp, Users, type LucideIcon,
} from "lucide-react";

/** Icons are stored by name in the database; map only known names. */
const ICONS: Record<string, LucideIcon> = {
  stamp: Stamp, "file-signature": FileSignature, home: Home, "mail-warning": MailWarning,
  landmark: Landmark, briefcase: Briefcase, users: Users, "badge-check": BadgeCheck, "file-text": FileText,
};
export const iconFor = (name?: string | null): LucideIcon => (name && ICONS[name]) || FileText;
