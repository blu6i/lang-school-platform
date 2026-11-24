import { z } from "zod";

import { ClientProfileSchema } from "../user/schemas";
import type { ClientDetail } from "../user/types";

export const ApplicationStatusSchema = z.enum([
  "new",
  "in_review",
  "on_hold",
  "approved",
  "rejected",
  "canceled",
]);

export const SubmissionChannelSchema = z.enum(["website", "cabinet", "crm"]);

export const GuestApplicantSchema = z.object({
  id: z.number(),
  first_name: z.string(),
  last_name: z.string(),
  middle_name: z.string(),
  birth_date: z.string().nullable(),
  phone: z.string(),
  email: z.string(),
  created_at: z.string(),
});

export const GuestChildSchema = z.object({
  id: z.number(),
  first_name: z.string(),
  last_name: z.string(),
  middle_name: z.string(),
  birth_date: z.string(),
  relation_type: z.number(),
});

export const GroupApplicationAuditSchema = z.object({
  id: z.number(),
  previous_status: z.string().nullable(),
  new_status: z.string(),
  description: z.string(),
  changed_employee: z.number().nullable(),
  changed_employee_name: z.string().nullable().optional(),
  changed_at: z.string(),
});

export const GroupApplicationSchema = z.object({
  id: z.number(),
  guest_applicant: GuestApplicantSchema.nullable(),
  client_applicant: z.number().nullable(),
  target_guest_child: GuestChildSchema.nullable(),
  target_client_child: z.number().nullable(),
  converted_client: z.number().nullable(),
  submission_channel: SubmissionChannelSchema,
  created_employee: z.number().nullable(),
  target_language: z.number().nullable(),
  target_level: z.number().nullable(),
  client_description: z.string(),
  target_group: z.number().nullable(),
  current_status: ApplicationStatusSchema,
  submitted_at: z.string(),
  locked_by: z.number().nullable(),
  locked_by_name: z.string().nullable(),
  locked_at: z.string().nullable(),
  is_locked_by_me: z.boolean(),
  can_take_in_work: z.boolean(),
  is_readonly: z.boolean(),
  audits: z.array(GroupApplicationAuditSchema),
});

export const RelatedApplicationBriefSchema = z.object({
  id: z.number(),
  current_status: ApplicationStatusSchema,
  submission_channel: z.string(),
  target_language: z.number().nullable(),
  target_level: z.number().nullable(),
  target_group: z.number().nullable(),
  target_group_name: z.string().nullable(),
  applicant_name: z.string().optional(),
  submitted_at: z.string(),
});

export const GroupApplicationDetailSchema = GroupApplicationSchema.extend({
  target_group_name: z.string().nullable(),
  has_existing_client: z.boolean(),
  matched_client_id: z.number().nullable(),
  matched_client: z.custom<ClientDetail | null>(
    (val) => val === null || (typeof val === "object" && val !== null),
  ),
  related_applications: z.array(RelatedApplicationBriefSchema),
});

export const ApplicationEnrollResponseSchema = z.object({
  group_member_id: z.number(),
  client_id: z.number(),
  group_id: z.number(),
  is_active: z.boolean(),
  has_pdn_consent: z.boolean(),
});

export const ApplicationCreateClientResponseSchema = z.object({
  application: GroupApplicationDetailSchema,
  client: ClientProfileSchema,
  parent: ClientProfileSchema.optional(),
});
