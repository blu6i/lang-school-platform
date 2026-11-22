import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";

import { AuthFlow, figmaIcons, useAuth } from "@lang-school/shared";

import { CertificatesPage } from "./pages/student-cabinet/CertificatesPage";
import { GradesPage } from "./pages/student-cabinet/GradesPage";
import { ProfilePage } from "./pages/student-cabinet/ProfilePage";
import { SchedulePage } from "./pages/student-cabinet/SchedulePage";
import { WelcomePage } from "./pages/student-cabinet/WelcomePage";

const queryClient = new QueryClient();

function ClientAppShell() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f4ef] text-[14px] text-[#4a5568]">
        Загрузка...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthFlow title="Вход в личный аккаунт" />;
  }

  return (
    <div className="min-h-screen bg-[#f6f4ef] font-['Inter',sans-serif] text-[#1a202c]">
      <header className="border-b border-[#ebe8df] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-[18px] font-semibold text-[#1a202c]">
            Личный кабинет ученика
          </Link>
          <div className="flex items-center gap-6">
            <nav className="hidden gap-4 text-[13px] font-medium text-[#4a5568] sm:flex">
              <Link to="/schedule" className="hover:text-[#1a202c]">
                Моё расписание
              </Link>
              <Link to="/grades" className="hover:text-[#1a202c]">
                Успеваемость
              </Link>
              <Link to="/certificates" className="hover:text-[#1a202c]">
                Мои сертификаты
              </Link>
              <Link to="/profile" className="hover:text-[#1a202c]">
                Профиль
              </Link>
            </nav>
            <div className="flex items-center gap-3">
              <span className="hidden text-[13px] text-[#4a5568] md:inline">{user?.email}</span>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex h-[32px] cursor-pointer items-center gap-[6px] rounded-[8px] bg-[#f1efea] px-[12px] text-[13px] font-medium text-[#1a202c] hover:bg-[#e5e2da]"
              >
                <img src={figmaIcons.logout} alt="" className="size-[16px]" />
                <span>Выход</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/grades" element={<GradesPage />} />
          <Route path="/certificates" element={<CertificatesPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<WelcomePage />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ClientAppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
