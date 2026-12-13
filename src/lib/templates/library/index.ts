import type { TemplateDefinition } from "@/lib/engine";
import { AFFIDAVITS } from "./affidavits";
import { AFFIDAVITS_2 } from "./affidavits-2";
import { AUTHORIZATIONS } from "./authorizations";
import { AUTHORIZATIONS_2 } from "./authorizations-2";
import { BUSINESS } from "./business";
import { BUSINESS_2 } from "./business-2";
import { COURT, FAMILY_COURT } from "./court";
import { FAMILY } from "./family";
import { NOTICES } from "./notices";
import { NOTICES_2 } from "./notices-2";
import { POWER_OF_ATTORNEY } from "./power-of-attorney";
import { POWER_OF_ATTORNEY_2 } from "./power-of-attorney-2";
import { PROPERTY } from "./property";
import { PROPERTY_2 } from "./property-2";
import type { LibraryTemplate } from "./common";

/** The full drafted template library (review_basis = user_lawyer): one template per catalogue document. */
export const LIBRARY: LibraryTemplate[] = [
  ...POWER_OF_ATTORNEY, ...POWER_OF_ATTORNEY_2,
  ...AFFIDAVITS, ...AFFIDAVITS_2,
  ...PROPERTY, ...PROPERTY_2,
  ...NOTICES, ...NOTICES_2,
  ...COURT,
  ...BUSINESS, ...BUSINESS_2,
  ...FAMILY, ...FAMILY_COURT,
  ...AUTHORIZATIONS, ...AUTHORIZATIONS_2,
];

/** As the engine sees it once loaded from the database. */
export function asDefinition(t: LibraryTemplate): TemplateDefinition {
  return { ...t.def, versionId: `library:${t.docSlug}`, versionNumber: 1, jurisdiction: "federal", isPlaceholder: false, reviewBasis: "user_lawyer" };
}
export type { LibraryTemplate };
