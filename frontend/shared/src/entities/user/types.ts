export type EmployeeRole = "admin" | "manager" | "teacher";
export type UserRole = EmployeeRole | "student" | "user";

export interface User {
  id: number;
  username: string | null;
  email: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  birth_date: string | null;
  primary_phone: string;
  phone: string;
  role: UserRole;
}

export interface ClientProfile {
  id: number;
  user: User;
  birth_date: string | null;
  notes: string;
}

export interface EmployeeProfile {
  id: number;
  user: User;
  role: EmployeeRole;
}
