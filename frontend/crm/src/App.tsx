import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactElement } from "react";

import {
  AuthFlow,
  AuthErrorScreen,
  AuthLoadingScreen,
  ToastProvider,
  useAuth,
} from "@lang-school/shared";

import { CrmLayout } from "./components/CrmLayout";
import { CrmAccessDenied } from "./components/CrmAccessDenied";
import { ApplicationDetailPage } from "./pages/crm/ApplicationDetailPage";
import { ApplicationsFunnelPage } from "./pages/crm/ApplicationsFunnelPage";
import { ClassroomCreatePage } from "./pages/crm/ClassroomCreatePage";
import { ClassroomDetailPage } from "./pages/crm/ClassroomDetailPage";
import { ClassroomsListPage } from "./pages/crm/ClassroomsListPage";
import { ClientCreatePage } from "./pages/crm/ClientCreatePage";
import { ClientDetailPage } from "./pages/crm/ClientDetailPage";
import { ClientsListPage } from "./pages/crm/ClientsListPage";
import { GroupsManagementPage } from "./pages/crm/GroupsManagementPage";
import { ScheduleOverviewPage } from "./pages/crm/ScheduleOverviewPage";
import { StaffAndDictionariesPage } from "./pages/crm/StaffAndDictionariesPage";
import { StudyGroupCreatePage } from "./pages/crm/StudyGroupCreatePage";
import { StudyGroupDetailPage } from "./pages/crm/StudyGroupDetailPage";
import { StudyPlanCreatePage } from "./pages/crm/StudyPlanCreatePage";
import { StudyPlanDetailPage } from "./pages/crm/StudyPlanDetailPage";
import { StudyPlansListPage } from "./pages/crm/StudyPlansListPage";
import { TeacherCreatePage } from "./pages/crm/TeacherCreatePage";
import { TeacherDetailPage } from "./pages/crm/TeacherDetailPage";
import { TeachersListPage } from "./pages/crm/TeachersListPage";
import { WelcomePage } from "./pages/crm/WelcomePage";

const queryClient = new QueryClient();

/**
 * Корневая оболочка CRM с проверкой авторизации и ролевой маршрутизацией.
 */
function CrmAppShell() {
  const {
    isAuthenticated,
    isLoading,
    isError: authError,
    retryAuth,
    hasStoredSession,
    hasRole,
  } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (authError && hasStoredSession) {
    return <AuthErrorScreen onRetry={() => void retryAuth()} />;
  }

  if (!isAuthenticated) {
    return <AuthFlow title="Вход в систему CRM" />;
  }

  const managerRoute = (element: ReactElement) =>
    hasRole(["admin", "manager"]) ? element : <CrmAccessDenied />;
  const staffRoute = (element: ReactElement) =>
    hasRole(["admin", "manager", "teacher"]) ? element : <CrmAccessDenied />;

  return (
    <CrmLayout>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/schedule" element={staffRoute(<ScheduleOverviewPage />)} />
        <Route path="/applications" element={managerRoute(<ApplicationsFunnelPage />)} />
        <Route path="/applications/:id" element={managerRoute(<ApplicationDetailPage />)} />
        <Route path="/clients" element={managerRoute(<ClientsListPage />)} />
        <Route path="/clients/new" element={managerRoute(<ClientCreatePage />)} />
        <Route path="/clients/:id" element={managerRoute(<ClientDetailPage />)} />
        <Route path="/groups" element={staffRoute(<GroupsManagementPage />)} />
        <Route path="/groups/new" element={managerRoute(<StudyGroupCreatePage />)} />
        <Route path="/groups/:id" element={staffRoute(<StudyGroupDetailPage />)} />
        <Route path="/study-plans" element={managerRoute(<StudyPlansListPage />)} />
        <Route path="/study-plans/new" element={managerRoute(<StudyPlanCreatePage />)} />
        <Route path="/study-plans/:id" element={managerRoute(<StudyPlanDetailPage />)} />
        <Route path="/teachers" element={managerRoute(<TeachersListPage />)} />
        <Route path="/teachers/new" element={managerRoute(<TeacherCreatePage />)} />
        <Route
          path="/teachers/:id"
          element={
            hasRole(["admin", "manager", "teacher"]) ? (
              <TeacherDetailPage />
            ) : (
              <CrmAccessDenied />
            )
          }
        />
        <Route path="/classrooms" element={managerRoute(<ClassroomsListPage />)} />
        <Route path="/classrooms/new" element={managerRoute(<ClassroomCreatePage />)} />
        <Route path="/classrooms/:id" element={managerRoute(<ClassroomDetailPage />)} />
        <Route path="/staff" element={managerRoute(<StaffAndDictionariesPage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </CrmLayout>
  );
}

/**
 * Корневой компонент приложения CRM с провайдерами запросов, уведомлений и роутером.
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter basename="/crm">
          <CrmAppShell />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
