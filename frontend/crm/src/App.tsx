import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AuthFlow, useAuth } from "@lang-school/shared";

import { CrmLayout } from "./components/CrmLayout";
import { ApplicationsFunnelPage } from "./pages/crm/ApplicationsFunnelPage";
import { GradebookPage } from "./pages/crm/GradebookPage";
import { GroupsManagementPage } from "./pages/crm/GroupsManagementPage";
import { StaffAndDictionariesPage } from "./pages/crm/StaffAndDictionariesPage";
import { WelcomePage } from "./pages/crm/WelcomePage";

const queryClient = new QueryClient();

function CrmAppShell() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f4ef] text-[14px] text-[#4a5568]">
        Загрузка...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthFlow title="Вход в систему CRM" />;
  }

  return (
    <CrmLayout>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/applications" element={<ApplicationsFunnelPage />} />
        <Route path="/groups" element={<GroupsManagementPage />} />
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
      <BrowserRouter basename="/crm">
        <CrmAppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
