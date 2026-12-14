import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import type { ReactElement } from "react";

import {
  AccountActivateFlow,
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
import { StaffDashboardPage } from "./pages/crm/StaffDashboardPage";
import { StaffManagementPage } from "./pages/crm/StaffManagementPage";
import { StudyGroupCreatePage } from "./pages/crm/StudyGroupCreatePage";
import { StudyGroupDetailPage } from "./pages/crm/StudyGroupDetailPage";
import { StudyPlanCreatePage } from "./pages/crm/StudyPlanCreatePage";
import { StudyPlanDetailPage } from "./pages/crm/StudyPlanDetailPage";
import { StudyPlansListPage } from "./pages/crm/StudyPlansListPage";
import { TeacherCreatePage } from "./pages/crm/TeacherCreatePage";
import { TeacherDetailPage } from "./pages/crm/TeacherDetailPage";
import { TeachersListPage } from "./pages/crm/TeachersListPage";

const queryClient = new QueryClient();

/**
 * Корневая оболочка CRM с проверкой авторизации и ролевой маршрутизацией.
 */
function CrmAppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isAuthenticated,
    isLoading,
    isError: authError,
    retryAuth,
    hasStoredSession,
    hasRole,
  } = useAuth();

  if (location.pathname === "/activate") {
    const token = new URLSearchParams(location.search).get("token") ?? "";
    return (
      <AccountActivateFlow
        token={token}
        onGoToLogin={() => navigate("/", { replace: true })}
        onSuccess={() => navigate("/", { replace: true })}
      />
    );
  }

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (authError && hasStoredSession) {
    return <AuthErrorScreen onRetry={() => void retryAuth()} />;
  }

  if (!isAuthenticated) {
    return <AuthFlow title="Вход в систему CRM" showAccountRecovery={false} />;
  }

  const directorRoute = (element: ReactElement) =>
    hasRole(["admin"]) ? element : <CrmAccessDenied />;
  const clientManagerRoute = (element: ReactElement) =>
    hasRole(["admin", "manager"]) ? element : <CrmAccessDenied />;
  const methodistRoute = (element: ReactElement) =>
    hasRole(["admin", "methodist"]) ? element : <CrmAccessDenied />;
  const staffReadRoute = (element: ReactElement) =>
    hasRole(["admin", "manager", "methodist"]) ? element : <CrmAccessDenied />;
  const allCrmRoute = (element: ReactElement) =>
    hasRole(["admin", "manager", "methodist", "teacher"]) ? (
      element
    ) : (
      <CrmAccessDenied />
    );

  return (
    <CrmLayout>
      <Routes>
        <Route path="/" element={<StaffDashboardPage />} />
        <Route path="/schedule" element={allCrmRoute(<ScheduleOverviewPage />)} />
        <Route
          path="/applications"
          element={clientManagerRoute(<ApplicationsFunnelPage />)}
        />
        <Route
          path="/applications/:id"
          element={clientManagerRoute(<ApplicationDetailPage />)}
        />
        <Route path="/clients" element={clientManagerRoute(<ClientsListPage />)} />
        <Route
          path="/clients/new"
          element={clientManagerRoute(<ClientCreatePage />)}
        />
        <Route
          path="/clients/:id"
          element={clientManagerRoute(<ClientDetailPage />)}
        />
        <Route path="/groups" element={allCrmRoute(<GroupsManagementPage />)} />
        <Route path="/groups/new" element={directorRoute(<StudyGroupCreatePage />)} />
        <Route path="/groups/:id" element={allCrmRoute(<StudyGroupDetailPage />)} />
        <Route path="/study-plans" element={methodistRoute(<StudyPlansListPage />)} />
        <Route
          path="/study-plans/new"
          element={methodistRoute(<StudyPlanCreatePage />)}
        />
        <Route
          path="/study-plans/:id"
          element={methodistRoute(<StudyPlanDetailPage />)}
        />
        <Route path="/teachers" element={staffReadRoute(<TeachersListPage />)} />
        <Route path="/teachers/new" element={directorRoute(<TeacherCreatePage />)} />
        <Route
          path="/teachers/:id"
          element={allCrmRoute(<TeacherDetailPage />)}
        />
        <Route path="/classrooms" element={staffReadRoute(<ClassroomsListPage />)} />
        <Route
          path="/classrooms/new"
          element={directorRoute(<ClassroomCreatePage />)}
        />
        <Route
          path="/classrooms/:id"
          element={staffReadRoute(<ClassroomDetailPage />)}
        />
        <Route path="/staff" element={directorRoute(<StaffManagementPage />)} />
        <Route
          path="/dictionaries"
          element={directorRoute(<StaffAndDictionariesPage />)}
        />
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
