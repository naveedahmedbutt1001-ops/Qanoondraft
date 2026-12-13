/**
 * Core types for the schema-driven document engine.
 *
 * The engine is framework-free: it has no React, Next.js or Supabase imports,
 * so it can run in an API route, a background worker or a test.
 * A TemplateDefinition is what the database's template_versions +
 * template_fields + template_clauses + template_translations rows assemble into.
 */

export type Lang = "en" | "ur";

export type Jurisdiction =
  | "federal" | "punjab" | "sindh" | "kpk" | "balochistan" | "ict" | "ajk" | "gb";

export type Bilingual = { en: string; ur: string };

export type FieldType =
  | "text" | "textarea" | "select" | "radio" | "checkbox"
  | "date" | "cnic" | "phone" | "email" | "number" | "currency";

export interface FieldOption { value: string; label: Bilingual }

export interface FieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  /** ECMAScript regex source, evaluated without flags */
  pattern?: string;
  patternMessage?: Bilingual;
  /** dates: disallow future / past dates */
  notFuture?: boolean;
  notPast?: boolean;
}

/** A small, serialisable condition language stored as JSON in the database. */
export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { field: string; op: "eq" | "neq"; value: string | number | boolean }
  | { field: string; op: "in" | "notIn"; value: Array<string | number> }
  | { field: string; op: "gt" | "gte" | "lt" | "lte"; value: number }
  | { field: string; op: "truthy" | "falsy" };

export interface FieldDef {
  key: string;
  section: string;
  type: FieldType;
  label: Bilingual;
  help?: Bilingual;
  placeholder?: string;
  required?: boolean;
  /** Required only while this condition holds (in addition to visibility). */
  requiredWhen?: Condition;
  options?: FieldOption[];
  validation?: FieldValidation;
  /** Field is shown (and validated) only when this holds. */
  showWhen?: Condition;
  /** Mask in lists, logs and audit metadata. */
  sensitive?: boolean;
}

export interface SectionDef {
  key: string;
  title: Bilingual;
  description?: Bilingual;
  /** Repeating section: values are stored as an array under data[key]. */
  repeat?: { min: number; max: number; itemLabel: Bilingual };
  showWhen?: Condition;
}

export type ClauseKind =
  | "title" | "heading" | "preamble" | "recital" | "clause" | "signature_block" | "witness_block" | "note";

export interface ClauseDef {
  key: string;
  kind: ClauseKind;
  numbered?: boolean;
  includeWhen?: Condition;
  /** Render once for each item of a repeating section. */
  repeatOver?: string;
  body: Partial<Record<Lang, string>>;
}

export interface Formalities {
  stampPaper?: boolean;
  notarization?: boolean;
  attestation?: boolean;
  registration?: boolean;
  witnesses?: number;
  courtFiling?: boolean;
  lawyerReview?: boolean;
}

export interface TemplateDefinition {
  versionId: string;
  versionNumber: number;
  documentName: Bilingual;
  variantName: Bilingual;
  jurisdiction: Jurisdiction;
  languages: Lang[];
  /** Development samples are watermarked and can never be published. */
  isPlaceholder: boolean;
  /**
   * "platform": approved by the platform's legal reviewer.
   * "user_lawyer": published as a drafting aid WITHOUT platform legal review;
   * every output says so and tells the user to have their own lawyer review it.
   */
  reviewBasis?: "platform" | "user_lawyer";
  legalReview?: { reviewedAt: string; reviewerName: string } | null;
  formalities: Formalities;
  sections: SectionDef[];
  fields: FieldDef[];
  clauses: ClauseDef[];
}

export type FieldValue = string | number | boolean | null | undefined;
export type RepeatItem = Record<string, FieldValue>;
export type FormData = Record<string, FieldValue | RepeatItem[]>;

export interface ValidationError {
  /** "principal_cnic" or "witnesses.1.cnic" */
  path: string;
  message: Bilingual;
}

/** Output of assembly: a language-specific, format-neutral document. */
export interface DocumentBlock {
  kind: ClauseKind;
  number?: number;
  text: string;
}
export interface DocumentModel {
  lang: Lang;
  dir: "ltr" | "rtl";
  title: string;
  blocks: DocumentBlock[];
  watermark?: string;
  footerNote: string;
  meta: { versionId: string; versionNumber: number; jurisdiction: Jurisdiction; generatedAt: string };
}
