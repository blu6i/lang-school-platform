import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";

import { CertificatesPage } from "./pages/student-cabinet/CertificatesPage";
import { GradesPage } from "./pages/student-cabinet/GradesPage";
import { ProfilePage } from "./pages/student-cabinet/ProfilePage";
import { SchedulePage } from "./pages/student-cabinet/SchedulePage";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
              <h1 className="text-lg font-semibold">Личный кабинет ученика</h1>
              <nav className="flex gap-4 text-sm">
                <Link to="/schedule" className="hover:underline">
                  Моё расписание
                </Link>
                <Link to="/grades" className="hover:underline">
                  Успеваемость
                </Link>
                <Link to="/certificates" className="hover:underline">
                  Мои сертификаты
                </Link>
                <Link to="/profile" className="hover:underline">
                  Профиль
                </Link>
              </nav>
            </div>
          </header>

          <main className="mx-auto max-w-5xl px-6 py-8">
            <Routes>
              <Route path="/" element={<Navigate to="/schedule" replace />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/grades" element={<GradesPage />} />
              <Route path="/certificates" element={<CertificatesPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
