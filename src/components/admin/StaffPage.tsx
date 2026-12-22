import { AdminShell, type AdminNavKey } from "@/components/admin/AdminShell";
import { countFailedJobs } from "@/server/admin";
import { requireStaff, type StaffSession } from "@/server/admin/session";

/**
 * ห่อทุกหน้าหลังบ้านที่ต้องเข้าสู่ระบบ: ตรวจเซสชัน/Membership (ไม่ผ่านจะถูกส่งไปหน้า login)
 * แล้วใส่โครงหน้า ตัวนับงานล้มเหลวบนเมนูมาจากร้านที่เลือกเท่านั้น
 */
export async function StaffPage({
  active,
  children,
}: {
  active: AdminNavKey;
  children: (staff: StaffSession) => React.ReactNode | Promise<React.ReactNode>;
}) {
  const staff = await requireStaff();
  const failed = await countFailedJobs(staff.deps, staff.ctx);
  const body = await children(staff);
  return (
    <AdminShell
      active={active}
      user={staff.user}
      memberships={staff.memberships}
      current={staff.active}
      failedJobs={typeof failed === "number" ? failed : 0}
    >
      {body}
    </AdminShell>
  );
}
