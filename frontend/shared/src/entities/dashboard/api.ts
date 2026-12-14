import { apiClient } from "../../shared/api/axios";
import type { StaffDashboardResponse } from "./types";

/**
 * Загружает данные рабочего стола текущего сотрудника CRM, адаптированные под его роль.
 */
export async function fetchStaffDashboard(): Promise<StaffDashboardResponse> {
  const { data } = await apiClient.get<StaffDashboardResponse>(
    "/education/dashboard/",
  );
  return data;
}
