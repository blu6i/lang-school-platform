import { z } from "zod";

export const UserRoleSchema = z.enum([
  "admin",
  "manager",
  "teacher",
  "student",
  "user",
]);

export const ClientLifecycleStatusSchema = z.enum([
  "lead",
  "active",
  "alumni",
  "archived",
]);

export const UserSchema = z.object({
  id: z.number(),
  username: z.string().nullable(),
  email: z.string().nullable(),
  first_name: z.string(),
  last_name: z.string(),
  middle_name: z.string(),
  birth_date: z.string().nullable(),
  primary_phone: z.string().nullable(),
  phone: z.string().nullable(),
  role: UserRoleSchema,
  employee_id: z.number().nullable().optional(),
});

export const ClientProfileSchema = z.object({
  id: z.number(),
  case_number: z.string().optional(),
  user: UserSchema,
  birth_date: z.string().nullable().optional(),
  notes: z.string().optional(),
  certificate_publication_confirmed: z.boolean().optional(),
  certificate_publication_allowed: z.boolean().optional(),
  lifecycle_status: ClientLifecycleStatusSchema.optional(),
});

export const ContractConsentAuditSchema = z.object({
  id: z.number(),
  contract_number: z.string().optional(),
  contract_type: z.string().optional(),
  action_type: z.string(),
  performed_at: z.string(),
  revoked_at: z.string().nullable(),
  sign_method: z.string(),
  sign_identifier: z.string(),
  document_version: z.string(),
  document_effective_from: z.string().nullable().optional(),
});

export const ContractTypeSchema = z.enum([
  "education",
  "pdn",
  "marketing",
  "certificate_publication",
]);
export const ContractStatusSchema = z.enum([
  "draft",
  "active",
  "terminated",
  "expired",
]);

export const ClientContractSchema = z.object({
  id: z.number(),
  contract_number: z.string(),
  contract_type: ContractTypeSchema,
  status: ContractStatusSchema,
  valid_from: z.string(),
  valid_to: z.string().nullable(),
  client: z.number(),
  subject_client: z.number(),
  client_case_number: z.string().nullable().optional(),
  latest_audit: ContractConsentAuditSchema.nullable(),
  pep_audit: ContractConsentAuditSchema.nullable(),
  paper_audit: ContractConsentAuditSchema.nullable(),
});

export const LegalDocumentVersionSchema = z.object({
  id: z.number(),
  doc_type: z.string(),
  version: z.string(),
  title: z.string(),
  content: z.string(),
  content_hash: z.string(),
  effective_from: z.string(),
  is_active: z.boolean(),
});
