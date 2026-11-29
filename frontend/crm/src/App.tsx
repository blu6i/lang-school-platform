import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import {
  AuthFlow,
  AuthLoadingScreen,
  ToastProvider,
  useAuth,
} from "@lang-school/shared";

import { CrmLayout } from "./components/CrmLayout";
import { ApplicationDetailPage } from "./pages/crm/ApplicationDetailPage";
import { ApplicationsFunnelPage } from "./pages/crm/ApplicationsFunnelPage";
import { ClassroomCreatePage } from "./pages/crm/ClassroomCreatePage";
import { ClassroomDetailPage } from "./pages/crm/ClassroomDetailPage";
import { ClassroomsListPage } from "./pages/crm/ClassroomsListPage";
import { ClientCreatePage } from "./pages/crm/ClientCreatePage";
import { ClientDetailPage } from "./pages/crm/ClientDetailPage";
import { ClientsListPage } from "./pages/crm/ClientsListPage";
import { GradebookPage } from "./pages/crm/GradebookPage";
import { GroupsManagementPage } from "./pages/crm/GroupsManagementPage";
import { StaffAndDictionariesPage } from "./pages/crm/StaffAndDictionariesPage";
import { StudyPlanCreatePage } from "./pages/crm/StudyPlanCreatePage";
import { StudyPlanDetailPage } from "./pages/crm/StudyPlanDetailPage";
import { StudyPlansListPage } from "./pages/crm/StudyPlansListPage";
import { WelcomePage } from "./pages/crm/WelcomePage";

const queryClient = new QueryClient();

function CrmAppShell() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <AuthFlow title="Вход в систему CRM" />;
  }

  return (
    <CrmLayout>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/applications" element={<ApplicationsFunnelPage />} />
        <Route path="/applications/:id" element={<ApplicationDetailPage />} />
        <Route path="/clients" element={<ClientsListPage />} />
        <Route path="/clients/new" element={<ClientCreatePage />} />
        <Route path="/clients/:id" element={<ClientDetailPage />} />
        <Route path="/groups" element={<GroupsManagementPage />} />
        <Route path="/study-plans" element={<StudyPlansListPage />} />
        <Route path="/study-plans/new" element={<StudyPlanCreatePage />} />
        <Route path="/study-plans/:id" element={<StudyPlanDetailPage />} />
        <Route path="/classrooms" element={<ClassroomsListPage />} />
        <Route path="/classrooms/new" element={<ClassroomCreatePage />} />
        <Route path="/classrooms/:id" element={<ClassroomDetailPage />} />
        <Route path="/gradebook" element={<GradebookPage />} />
        <Route path="/staff" element={<StaffAndDictionariesPage />} />
        <Route path="*" element={<WelcomePage />} />
      </Routes>
    </CrmLayout>
  );
}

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
