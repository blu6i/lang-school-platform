import { type ReactNode, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import {
  Button,
  figmaIcons,
  IconButton,
  LogoutButton,
  type User,
  type UserRole,
  USER_ROLE_LABELS,
  useAuth,
} from "@lang-school/shared";

interface NavItem {
  label: string;
  to: string;
  icon: string;
  roles?: UserRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
  roles?: UserRole[];
}

const DIRECTOR_ROLES: UserRole[] = ["admin"];
const CLIENT_MANAGER_ROLES: UserRole[] = ["admin", "manager"];
const METHODIST_ROLES: UserRole[] = ["admin", "methodist"];
const STAFF_READ_ROLES: UserRole[] = ["admin", "manager", "methodist"];
const ALL_CRM_ROLES: UserRole[] = ["admin", "manager", "methodist", "teacher"];

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Оперативный блок",
    items: [
      { label: "Рабочий стол", to: "/", icon: figmaIcons.dashboard },
      {
        label: "Заявки",
        to: "/applications",
        icon: figmaIcons.inbox,
        roles: CLIENT_MANAGER_ROLES,
      },
      {
        label: "Расписание и календарь",
        to: "/schedule",
        icon: figmaIcons.calendar,
        roles: ALL_CRM_ROLES,
      },
    ],
  },
  {
    title: "Учебный процесс",
    items: [
      {
        label: "Учебные группы",
        to: "/groups",
        icon: figmaIcons.users,
        roles: ALL_CRM_ROLES,
      },
      {
        label: "Преподаватели",
        to: "/teachers",
        icon: figmaIcons.teacher,
        roles: STAFF_READ_ROLES,
      },
      {
        label: "Учебные планы",
        to: "/study-plans",
        icon: figmaIcons.book,
        roles: METHODIST_ROLES,
      },
      {
        label: "Кабинеты",
        to: "/classrooms",
        icon: figmaIcons.door,
        roles: STAFF_READ_ROLES,
      },
    ],
  },
  {
    title: "Клиентская база",
    items: [
      {
        label: "Клиенты и представители",
        to: "/clients",
        icon: figmaIcons.contacts,
        roles: CLIENT_MANAGER_ROLES,
      },
    ],
  },
  {
    title: "Персонал и справочники",
    items: [
      {
        label: "Сотрудники CRM",
        to: "/staff",
        icon: figmaIcons.users,
        roles: DIRECTOR_ROLES,
      },
      {
        label: "Справочники и настройки",
        to: "/dictionaries",
        icon: figmaIcons.settings,
        roles: DIRECTOR_ROLES,
      },
    ],
  },
];

/**
 * Формирует сокращённое имя пользователя («Фамилия И. О.») для отображения в боковой панели.
 *
 * @param user Текущий авторизованный пользователь или null.
 */
function formatShortName(user: User | null): string {
  if (!user) return "Пользователь";
  if (user.last_name && user.first_name) {
    const firstInitial = `${user.first_name.charAt(0)}.`;
    const middleInitial = user.middle_name ? ` ${user.middle_name.charAt(0)}.` : "";
    return `${user.last_name} ${firstInitial}${middleInitial}`;
  }
  return user.email ?? user.primary_phone ?? "Пользователь";
}

export interface CrmLayoutProps {
  children: ReactNode;
}

/**
 * Основной макет CRM со сворачиваемым боковым меню навигации и областью содержимого.
 */
export function CrmLayout({ children }: CrmLayoutProps) {
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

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
          {NAV_GROUPS.map((group, groupIndex) => {
            const baseItems = group.items.filter(
              (item) => !item.roles || hasRole(item.roles),
            );
            const items =
              groupIndex === 0 && user?.role === "teacher" && user.employee_id
                ? [
                    ...baseItems,
                    {
                      label: "Мой профиль",
                      to: `/teachers/${user.employee_id}`,
                      icon: figmaIcons.teacher,
                    },
                  ]
                : baseItems;
            if (items.length === 0) return null;
            return (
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

                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    title={collapsed ? item.label : undefined}
                    className={
                      collapsed
                        ? "relative mx-auto flex h-[40px] w-[44px] items-center justify-center rounded-[8px] text-[#cbd5e1] transition-colors hover:bg-white/[0.06]"
                        : "flex h-[38px] items-center gap-[10px] rounded-[8px] px-[10px] text-[13px] font-normal leading-[18px] text-[#cbd5e1] transition-colors hover:bg-white/[0.06]"
                    }
                  >
                    <img src={item.icon} alt="" className="size-[18px] shrink-0" />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
            );
          })}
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
              hidden={!hasRole(CLIENT_MANAGER_ROLES)}
              leadingIcon={<img src={figmaIcons.plus} alt="" className="size-5 shrink-0" />}
            >
              Добавить клиента
            </Button>
          </div>

          <div className="flex items-center gap-[16px]">
            <div className="flex flex-col gap-px whitespace-nowrap">
              <span className="text-[13px] font-medium leading-[18px] text-[var(--text-primary,#1a202c)]">
                {formatShortName(user)}
              </span>
              <span className="text-[11px] leading-[14px] text-[var(--text-muted,#718096)]">
                {(user?.role && USER_ROLE_LABELS[user.role]) || "Сотрудник"}
              </span>
            </div>

            <div className="h-[24px] w-px bg-[var(--border-subtle,#ebe8df)]" />

            <LogoutButton />
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
