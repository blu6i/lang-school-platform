import { apiClient } from "../../shared/api/axios";
import type {
  AddChildToParentPayload,
  ClientDetail,
  ClientGroupMembership,
  ClientListItem,
  ClientListParams,
  ClientProfile,
  ClientUpdatePayload,
  ConfirmPdnPayload,
  CreateClientPayload,
  CreateClientResponse,
  PaginatedResponse,
  User,
} from "./types";

export async function getCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>("/users/me/");
  return data;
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
): Promise<ClientDetail> {
  const { data } = await apiClient.post<ClientDetail>(
    `/users/clients/${id}/confirm-pdn/`,
    payload ?? {},
  );
  return data;
}

export async function archiveClient(id: number): Promise<ClientDetail> {
  const { data } = await apiClient.post<ClientDetail>(
    `/users/clients/${id}/archive/`,
    {},
  );
  return data;
}

export async function getClientGroups(
  id: number,
): Promise<ClientGroupMembership[]> {
  const { data } = await apiClient.get<ClientGroupMembership[]>(
    `/users/clients/${id}/groups/`,
  );
  return data;
}

export async function createClientChild(
  parentId: number,
  payload: AddChildToParentPayload,
): Promise<ClientProfile> {
  const { data } = await apiClient.post<ClientProfile>(
    `/users/clients/${parentId}/children/`,
    payload,
  );
  return data;
}
