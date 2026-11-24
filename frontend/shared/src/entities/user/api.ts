import { z } from "zod";

import { apiClient } from "../../shared/api/axios";
import { parseApiResponse } from "../../shared/api/validate";
import {
  ClientContractSchema,
  ClientProfileSchema,
  ContractConsentAuditSchema,
  LegalDocumentVersionSchema,
  UserSchema,
} from "./schemas";
import type {
  AddChildToParentPayload,
  ClientConsentActionPayload,
  ClientContract,
  ClientDetail,
  ClientGroupMembership,
  ClientListItem,
  ClientListParams,
  ClientProfile,
  ClientRevokeConsentPayload,
  ClientUpdatePayload,
  ConfirmPdnPayload,
  ContractConsentAudit,
  CreateClientPayload,
  CreateClientResponse,
  LegalDocumentVersion,
  PaginatedResponse,
  User,
} from "./types";

export async function getCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<unknown>("/users/me/");
  return parseApiResponse(UserSchema, data, "GET /users/me/");
}

export async function getClients(
  params?: ClientListParams,
): Promise<PaginatedResponse<ClientListItem>> {
  const { data } = await apiClient.get<PaginatedResponse<ClientListItem>>(
    "/users/clients/",
    { params },
  );
  return data;
}

export async function createClient(
  payload: CreateClientPayload,
): Promise<CreateClientResponse> {
  const { data } = await apiClient.post<CreateClientResponse>(
    "/users/clients/",
    payload,
  );
  return data;
}

export async function getClientById(id: number): Promise<ClientDetail> {
  const { data } = await apiClient.get<ClientDetail>(`/users/clients/${id}/`);
  return data;
}

export async function updateClient(
  id: number,
  payload: ClientUpdatePayload,
): Promise<ClientDetail> {
  const { data } = await apiClient.patch<ClientDetail>(
    `/users/clients/${id}/`,
    payload,
  );
  return data;
}

export async function confirmClientPdn(
  id: number,
  payload?: ConfirmPdnPayload,
): Promise<ContractConsentAudit> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/confirm-pdn/`,
    payload ?? {},
  );
  return parseApiResponse(
    ContractConsentAuditSchema,
    data,
    `POST /users/clients/${id}/confirm-pdn/`,
  );
}

export async function archiveClient(id: number): Promise<ClientProfile> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/archive/`,
    {},
  );
  return parseApiResponse(
    ClientProfileSchema,
    data,
    `POST /users/clients/${id}/archive/`,
  );
}

export async function getClientGroups(
  id: number,
): Promise<ClientGroupMembership[]> {
  const { data } = await apiClient.get<ClientGroupMembership[]>(
    `/users/clients/${id}/groups/`,
  );
  return data;
}

const AddChildToParentResponseSchema = z.object({
  child: ClientProfileSchema,
  parent: ClientProfileSchema,
});

export async function createClientChild(
  parentId: number,
  payload: AddChildToParentPayload,
): Promise<ClientProfile> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${parentId}/children/`,
    payload,
  );
  const parsed = parseApiResponse(
    AddChildToParentResponseSchema,
    data,
    `POST /users/clients/${parentId}/children/`,
  );
  return parsed.child;
}

export async function getLegalDocuments(
  docType?: string,
): Promise<LegalDocumentVersion[]> {
  const { data } = await apiClient.get<unknown>("/users/legal-documents/", {
    params: docType ? { doc_type: docType } : undefined,
  });
  return parseApiResponse(
    z.array(LegalDocumentVersionSchema),
    data,
    "GET /users/legal-documents/",
  );
}

export async function getClientContracts(
  id: number,
): Promise<ClientContract[]> {
  const { data } = await apiClient.get<unknown>(
    `/users/clients/${id}/contracts/`,
  );
  return parseApiResponse(
    z.array(ClientContractSchema),
    data,
    `GET /users/clients/${id}/contracts/`,
  );
}

export async function confirmClientConsent(
  id: number,
  payload: ClientConsentActionPayload,
): Promise<ContractConsentAudit> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/confirm-consent/`,
    payload,
  );
  return parseApiResponse(
    ContractConsentAuditSchema,
    data,
    `POST /users/clients/${id}/confirm-consent/`,
  );
}

export async function revokeClientConsent(
  id: number,
  payload: ClientRevokeConsentPayload,
): Promise<ContractConsentAudit[]> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/revoke-consent/`,
    payload,
  );
  return parseApiResponse(
    z.array(ContractConsentAuditSchema),
    data,
    `POST /users/clients/${id}/revoke-consent/`,
  );
}
