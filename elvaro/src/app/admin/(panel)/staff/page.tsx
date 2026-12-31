import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { PermissionBox, RoleSelect, StaffForm } from "@/components/admin/Controls";
import { Title } from "@/components/admin/ui";

export const metadata = { title: "Staff and roles" };
export default async function Staff() {
  const me = await requireStaff("staff");
  const db = await userClient();
  const [{ data: people }, { data: roles }, { data: perms }, { data: rp }] = await Promise.all([
    db.from("profiles").select("id, full_name, email, role_id").not("role_id", "is", null).order("created_at"),
    db.from("roles").select("*"), db.from("permissions").select("*"), db.from("role_permissions").select("*"),
  ]);
  const options = (roles ?? []).map((r) => [r.id, r.name] as [string, string]);
  return (
    <>
      <Title>Staff and roles</Title>
      <div className="grid gap-4">
        <StaffForm roles={options.filter(([id]) => id !== "owner" || me.role === "owner")} />
        <section className="a-card overflow-x-auto"><table className="a-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>
          {people?.map((p) => <tr key={p.id}><td>{p.full_name}</td><td>{p.email}</td><td><RoleSelect userId={p.id} role={p.role_id} roles={options} disabled={p.id === me.id || (p.role_id === "owner" && me.role !== "owner")} /></td></tr>)}
        </tbody></table></section>
        <section className="a-card overflow-x-auto"><h2 className="mb-2">Role permissions</h2><table className="a-table"><thead><tr><th>Permission</th>{roles?.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead><tbody>
          {perms?.map((p) => <tr key={p.id}><td><span className="font-semibold capitalize">{p.id}</span><br /><span className="text-xs text-[var(--a-muted)]">{p.description}</span></td>{roles?.map((r) => <td key={r.id}><PermissionBox role={r.id} permission={p.id} on={!!rp?.some((x) => x.role_id === r.id && x.permission_id === p.id)} disabled={r.id === "owner" || r.id === me.role} /></td>)}</tr>)}
        </tbody></table></section>
      </div>
    </>
  );
}
