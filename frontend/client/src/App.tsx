import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import {
  AuthFlow,
  AuthErrorScreen,
  AuthLoadingScreen,
  LogoutButton,
  useAuth,
} from "@lang-school/shared";

import { CertificateVerifyPage } from "./pages/CertificateVerifyPage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { LandingPage } from "./pages/LandingPage";
import { CertificatesPage } from "./pages/student-cabinet/CertificatesPage";
import { GradesPage } from "./pages/student-cabinet/GradesPage";
import { ProfilePage } from "./pages/student-cabinet/ProfilePage";
import { SchedulePage } from "./pages/student-cabinet/SchedulePage";
import { WelcomePage } from "./pages/student-cabinet/WelcomePage";

const queryClient = new QueryClient();

/** Оболочка клиентского портала: маршрутизация публичных страниц, проверка авторизации и каркас личного кабинета ученика. */
function ClientAppShell() {
  const location = useLocation();
  const {
    user,
    isAuthenticated,
    isLoading,
    isError: authError,
    retryAuth,
    hasStoredSession,
  } = useAuth();

  if (location.pathname === "/feedback" || location.pathname === "/apply") {
    return <FeedbackPage />;
  }

  if (location.pathname === "/landing") {
    return <LandingPage />;
  }

  if (location.pathname.startsWith("/verify/")) {
    const token = location.pathname.slice("/verify/".length).split("/")[0] ?? "";
    return <CertificateVerifyPage token={decodeURIComponent(token)} />;
  }

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (authError && hasStoredSession) {
    return <AuthErrorScreen onRetry={() => void retryAuth()} />;
  }

  if (!isAuthenticated) {
    if (location.pathname === "/login") {
      return <AuthFlow title="Вход в личный аккаунт" />;
    }
    if (location.pathname === "/") {
      return <LandingPage />;
    }
    return <AuthFlow title="Вход в личный аккаунт" />;
  }

  if (location.pathname === "/login") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas,#f6f4ef)] font-['Inter',sans-serif] text-[var(--text-primary,#1a202c)]">
      <header className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            to="/"
            className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]"
          >
            Личный кабинет ученика
          </Link>
          <div className="flex items-center gap-6">
            <nav className="hidden gap-4 text-[13px] font-medium text-[var(--text-secondary,#4a5568)] sm:flex">
              <Link
                to="/schedule"
                className="hover:text-[var(--text-primary,#1a202c)]"
              >
                Моё расписание
              </Link>
              <Link
                to="/grades"
                className="hover:text-[var(--text-primary,#1a202c)]"
              >
                Успеваемость
              </Link>
              <Link
                to="/certificates"
                className="hover:text-[var(--text-primary,#1a202c)]"
              >
                Мои сертификаты
              </Link>
              <Link
                to="/profile"
                className="hover:text-[var(--text-primary,#1a202c)]"
              >
                Профиль
              </Link>
            </nav>
            <div className="flex items-center gap-3">
              <span className="hidden text-[13px] text-[var(--text-secondary,#4a5568)] md:inline">
                {user?.email}
              </span>
              <LogoutButton />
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

/** Корневой компонент клиентского приложения с провайдерами React Query и маршрутизатора. */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ClientAppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
