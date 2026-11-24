import { z } from "zod";

export const UserRoleSchema = z.enum([
  "admin",
  "manager",
  "teacher",
  "student",
  "user",
]);

export const ClientLifecycleStatusSchema = z.enum(["active", "archived"]);

export const UserSchema = z.object({
  id: z.number(),
  username: z.string().nullable(),
  email: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  middle_name: z.string(),
  birth_date: z.string().nullable(),
  primary_phone: z.string(),
  phone: z.string(),
  role: UserRoleSchema,
});

export const ClientProfileSchema = z.object({
  id: z.number(),
  user: UserSchema,
  birth_date: z.string().nullable().optional(),
  notes: z.string().optional(),
  lifecycle_status: ClientLifecycleStatusSchema.optional(),
});

export const ContractConsentAuditSchema = z.object({
  id: z.number(),
  action_type: z.string(),
  performed_at: z.string(),
  revoked_at: z.string().nullable(),
  sign_method: z.string(),
  sign_identifier: z.string(),
  document_version: z.string(),
});
