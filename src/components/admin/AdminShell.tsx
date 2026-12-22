import {
  CalendarDays,
  CirclePlus,
  Inbox,
  LayoutDashboard,
  LogOut,
  Store,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { logoutAction, switchTenantAction } from "@/app/admin/actions";
import type { MembershipInfo } from "@/server/admin";

export type AdminNavKey = "dashboard" | "calendar" | "new" | "inbox";

const NAV: { key: AdminNavKey; href: string; label: string; icon: LucideIcon }[] = [
  { key: "dashboard", href: "/admin", label: "ภาพรวม", icon: LayoutDashboard },
  { key: "calendar", href: "/admin/calendar", label: "ปฏิทิน", icon: CalendarDays },
  { key: "new", href: "/admin/bookings/new", label: "สร้างนัด", icon: CirclePlus },
  { key: "inbox", href: "/admin/inbox", label: "กล่องข้อความ", icon: Inbox },
];

const ROLE_LABEL = { OWNER: "เจ้าของร้าน", STAFF: "พนักงาน" } as const;

export interface AdminShellProps {
  active: AdminNavKey;
  user: { name: string };
  memberships: MembershipInfo[];
  current: MembershipInfo;
  failedJobs: number;
  children: React.ReactNode;
}

function NavLinks({
  active,
  failedJobs,
  layout,
}: {
  active: AdminNavKey;
  failedJobs: number;
  layout: "side" | "bottom";
}) {
  return (
    <>
      {NAV.map(({ key, href, label, icon: Icon }) => {
        const on = key === active;
        const shape =
          layout === "side"
            ? "flex-row gap-3 rounded-sm px-3"
            : "flex-1 flex-col justify-center gap-0.5 px-1 text-xs";
        const tone = on
          ? layout === "side"
            ? "bg-brand text-on-brand"
            : "bg-brand-tint text-brand font-semibold"
          : layout === "side"
            ? "text-on-accent"
            : "text-ink";
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`min-h-hit-min relative flex items-center text-base ${shape} ${tone}`}
          >
            <Icon aria-hidden="true" size={20} className="shrink-0" />
            <span>{label}</span>
            {key === "inbox" && failedJobs > 0 ? (
              <span
                data-testid="failed-badge"
                className="bg-danger text-on-brand rounded-pill ml-auto px-2 text-xs leading-5 font-semibold"
              >
                <span className="sr-only">งานล้มเหลว </span>
                {failedJobs}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

/** โครงหน้าหลังบ้าน: แถบข้างสีกรมบนเดสก์ท็อป และแถบเมนูล่างบนมือถือ (ธีม admin) */
export function AdminShell({
  active,
  user,
  memberships,
  current,
  failedJobs,
  children,
}: AdminShellProps) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="bg-accent text-on-accent hidden w-64 shrink-0 flex-col gap-6 p-4 md:flex">
        <div>
          <p className="text-lg font-semibold">thai-booking</p>
          <p className="text-sm">หลังบ้านสำหรับร้าน</p>
        </div>
        <nav aria-label="เมนูหลังบ้าน" className="flex flex-col gap-1">
          <NavLinks active={active} failedJobs={failedJobs} layout="side" />
        </nav>
        <div className="mt-auto space-y-3 text-sm">
          <p className="flex items-center gap-2">
            <Store aria-hidden="true" size={16} className="shrink-0" />
            <span data-testid="current-tenant">{current.name}</span>
          </p>
          <p>
            {user.name} · {ROLE_LABEL[current.role]}
          </p>
          <form action={logoutAction}>
            <button
              type="submit"
              className="min-h-hit-min flex w-full items-center gap-2 rounded-sm border border-current px-3"
            >
              <LogOut aria-hidden="true" size={16} />
              ออกจากระบบ
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-accent text-on-accent flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 md:hidden">
          <p className="font-semibold" data-testid="current-tenant-mobile">
            {current.name}
          </p>
          <p className="text-sm">{ROLE_LABEL[current.role]}</p>
          <form action={logoutAction} className="ml-auto">
            <button
              type="submit"
              className="min-h-hit-min flex items-center gap-1 rounded-sm px-2 text-sm"
            >
              <LogOut aria-hidden="true" size={16} />
              ออกจากระบบ
            </button>
          </form>
        </header>

        {memberships.length > 1 ? (
          <form
            action={switchTenantAction}
            className="bg-surface border-hairline flex flex-wrap items-center gap-2 border-b px-4 py-2"
          >
            <label htmlFor="tenant-switch" className="font-medium">
              ร้านที่จัดการ
            </label>
            <select
              id="tenant-switch"
              name="tenantId"
              defaultValue={current.tenantId}
              className="min-h-hit-min border-hairline bg-canvas text-ink rounded-sm border px-3"
            >
              {memberships.map((m) => (
                <option key={m.tenantId} value={m.tenantId}>
                  {m.name} ({ROLE_LABEL[m.role]})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-hit-min bg-brand text-on-brand rounded-button px-4 font-semibold"
            >
              สลับร้าน
            </button>
          </form>
        ) : null}

        <div className="flex-1 pb-24 md:pb-8">{children}</div>

        <nav
          aria-label="เมนูหลังบ้าน (มือถือ)"
          className="bg-canvas border-hairline fixed inset-x-0 bottom-0 z-10 flex border-t md:hidden"
        >
          <NavLinks active={active} failedJobs={failedJobs} layout="bottom" />
        </nav>
      </div>
    </div>
  );
}
