import { type ReactNode, useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import {
  Button,
  figmaIcons,
  IconButton,
  Tooltip,
  type User,
  useAuth,
} from "@lang-school/shared";

interface NavItem {
  label: string;
  to: string;
  icon: string;
  badgeDot?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Оперативный блок",
    items: [
      { label: "Рабочий стол", to: "/", icon: figmaIcons.dashboard },
      { label: "Заявки", to: "/applications", icon: figmaIcons.inbox, badgeDot: true },
      { label: "Расписание и календарь", to: "/schedule", icon: figmaIcons.calendar },
    ],
  },
  {
    title: "Учебный процесс",
    items: [
      { label: "Учебные группы", to: "/groups", icon: figmaIcons.users },
      { label: "Программы УМК", to: "/programs", icon: figmaIcons.book },
      { label: "Преподаватели", to: "/teachers", icon: figmaIcons.teacher },
      { label: "Кабинеты", to: "/classrooms", icon: figmaIcons.door },
    ],
  },
  {
    title: "Клиентская база",
    items: [
      { label: "Клиенты и представители", to: "/clients", icon: figmaIcons.contacts },
      { label: "Сертификаты", to: "/certificates", icon: figmaIcons.certificate },
    ],
  },
  {
    title: "Администрирование",
    items: [
      { label: "Справочники и настройки", to: "/staff", icon: figmaIcons.settings },
      { label: "Журнал событий", to: "/gradebook", icon: figmaIcons.history },
    ],
  },
];

function formatClock(date: Date): string {
  const weekday = date.toLocaleDateString("ru-RU", { weekday: "long" });
  const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  const dayMonthYear = date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${capitalizedWeekday}, ${dayMonthYear} · ${time}`;
}

function formatShortName(user: User | null): string {
  if (!user) return "Пользователь";
  if (user.last_name && user.first_name) {
    const firstInitial = `${user.first_name.charAt(0)}.`;
    const middleInitial = user.middle_name ? ` ${user.middle_name.charAt(0)}.` : "";
    return `${user.last_name} ${firstInitial}${middleInitial}`;
  }
  return user.email;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Старший администратор",
  manager: "Менеджер",
  teacher: "Преподаватель",
  student: "Ученик",
  user: "Пользователь",
};

export interface CrmLayoutProps {
  children: ReactNode;
}

export function CrmLayout({ children }: CrmLayoutProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex min-h-screen bg-[#f6f4ef] font-['Inter',sans-serif] text-[#1a202c]">
      {/* Sidebar (126:6130 / 126:6418) */}
      <aside
        className={
          collapsed
            ? "flex w-[68px] shrink-0 flex-col gap-[12px] bg-[#1a202c] px-[10px] py-[16px] transition-all"
            : "flex w-[256px] shrink-0 flex-col gap-[12px] bg-[#1a202c] px-[12px] py-[16px] transition-all"
        }
      >
        {/* Sidebar Header */}
        <div
          className={
            collapsed
              ? "flex items-center justify-center"
              : "flex items-center justify-between pl-[8px] pr-[2px]"
          }
        >
          {!collapsed && (
            <span className="text-[14px] font-semibold leading-[20px] text-[#f7fafc] whitespace-nowrap">
              Языковая школа
            </span>
          )}
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed((prev) => !prev)}
            title={collapsed ? "Развернуть меню" : "Свернуть меню"}
            aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
            className="bg-white/[0.06] text-white hover:bg-white/[0.12]"
            icon={
              <img
                src={figmaIcons.collapse}
                alt=""
                className={collapsed ? "size-[18px] rotate-180 transition-transform" : "size-[18px]"}
              />
            }
          />
        </div>

        {/* Navigation */}
        <nav className="flex flex-1 flex-col overflow-y-auto">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.title}>
              {groupIndex > 0 && (
                <div className={collapsed ? "py-[6px] px-[10px]" : "px-[8px] py-[10px]"}>
                  <div className="h-px w-full bg-white/[0.08]" />
                </div>
              )}

              <div className="flex flex-col gap-[2px]">
                {!collapsed && (
                  <div className="pb-[6px] pl-[10px] pt-[2px]">
                    <span className="text-[11px] font-semibold leading-[14px] tracking-[0.44px] text-[#8a94a6]">
                      {group.title}
                    </span>
                  </div>
                )}

                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      collapsed
                        ? `relative mx-auto flex h-[40px] w-[44px] items-center justify-center rounded-[8px] transition-colors ${
                            isActive
                              ? "bg-[#2d5a4c] text-[#f7fafc]"
                              : "text-[#cbd5e1] hover:bg-white/[0.06]"
                          }`
                        : `flex h-[38px] items-center gap-[10px] rounded-[8px] px-[10px] text-[13px] leading-[18px] transition-colors ${
                            isActive
                              ? "bg-[#2d5a4c] font-medium text-[#f7fafc]"
                              : "font-normal text-[#cbd5e1] hover:bg-white/[0.06]"
                          }`
                    }
                  >
                    <img src={item.icon} alt="" className="size-[18px] shrink-0" />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {item.badgeDot && (
                      <span
                        className={
                          collapsed
                            ? "absolute right-[7px] top-[8px] size-[5px] rounded-full bg-[#38a169]"
                            : "size-[6px] shrink-0 rounded-full bg-[#38a169]"
                        }
                      />
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* MainHeader (126:6082) */}
        <header className="flex h-[64px] shrink-0 items-center justify-between border-b border-[#ebe8df] bg-white px-[20px]">
          <div className="flex items-center gap-[16px]">
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate("/clients/new")}
              leadingIcon={<img src={figmaIcons.plus} alt="" className="size-5 shrink-0" />}
            >
              Добавить клиента
            </Button>
            <div className="h-[24px] w-px bg-[#ebe8df]" />
            <div className="hidden items-center gap-[8px] sm:flex">
              <img src={figmaIcons.time} alt="" className="size-[16px] shrink-0" />
              <span className="text-[13px] leading-[18px] text-[#4a5568] whitespace-nowrap">
                {formatClock(now)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-[16px]">
            <Tooltip content="Уведомления" placement="bottom">
              <div className="relative flex size-[40px] items-center justify-center rounded-[8px] hover:bg-[var(--surface-hover,#f1efea)]">
                <img src={figmaIcons.bell} alt="Уведомления" className="size-[20px]" />
                <span className="absolute right-[1px] top-[1px] flex size-[18px] items-center justify-center rounded-full border-[1.5px] border-white bg-[var(--status-canceled-fg,#c0392b)] text-[10px] font-semibold text-[var(--text-on-dark,#f7fafc)]">
                  9
                </span>
              </div>
            </Tooltip>

            <div className="h-[24px] w-px bg-[var(--border-subtle,#ebe8df)]" />

            <div className="flex flex-col gap-px whitespace-nowrap">
              <span className="text-[13px] font-medium leading-[18px] text-[var(--text-primary,#1a202c)]">
                {formatShortName(user)}
              </span>
              <span className="text-[11px] leading-[14px] text-[var(--text-muted,#718096)]">
                {(user?.role && ROLE_LABELS[user.role]) || "Сотрудник"}
              </span>
            </div>

            <div className="h-[24px] w-px bg-[var(--border-subtle,#ebe8df)]" />

            <Button
              variant="tertiary"
              size="sm"
              onClick={() => void logout()}
              leadingIcon={<img src={figmaIcons.logout} alt="" className="size-4 shrink-0" />}
            >
              Выход
            </Button>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
