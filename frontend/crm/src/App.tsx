import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";

import { ApplicationsFunnelPage } from "./pages/crm/ApplicationsFunnelPage";
import { GradebookPage } from "./pages/crm/GradebookPage";
import { GroupsManagementPage } from "./pages/crm/GroupsManagementPage";
import { StaffAndDictionariesPage } from "./pages/crm/StaffAndDictionariesPage";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename="/crm">
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
              <h1 className="text-lg font-semibold">Language School CRM</h1>
              <nav className="flex gap-4 text-sm">
                <Link to="/applications" className="hover:underline">
                  Воронка заявок
                </Link>
                <Link to="/groups" className="hover:underline">
                  Управление группами
                </Link>
                <Link to="/gradebook" className="hover:underline">
                  Электронный журнал
                </Link>
                <Link to="/staff" className="hover:underline">
                  Сотрудники и справочники
                </Link>
              </nav>
            </div>
          </header>

          <main className="mx-auto max-w-6xl px-6 py-8">
            <Routes>
              <Route path="/" element={<Navigate to="/applications" replace />} />
              <Route path="/applications" element={<ApplicationsFunnelPage />} />
              <Route path="/groups" element={<GroupsManagementPage />} />
              <Route path="/gradebook" element={<GradebookPage />} />
              <Route path="/staff" element={<StaffAndDictionariesPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
