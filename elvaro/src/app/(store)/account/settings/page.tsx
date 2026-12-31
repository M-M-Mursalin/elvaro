import { requireUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/store/AuthForm";
import { resetPassword, saveProfile } from "@/app/actions/account";

export default async function Settings() {
  const s = await requireUser("/account/settings");
  const { data } = await (await userClient()).from("profiles").select("marketing_opt_in").eq("id", s.id).single();
  return (
    <div className="grid max-w-3xl gap-10 md:grid-cols-2">
      <div><h2 className="mb-3 text-lg">Profile</h2><ActionForm action={saveProfile} submit="Save" fields={[{ name: "full_name", label: "Full name", value: s.name }, { name: "phone", label: "Mobile", type: "tel", value: s.phone }, { name: "marketing_opt_in", label: "Email me about new drops", type: "checkbox", value: data?.marketing_opt_in ? "on" : "" }]} /></div>
      <div><h2 className="mb-3 text-lg">Password</h2><ActionForm action={resetPassword} submit="Change password" fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password" }, { name: "confirm", label: "Repeat", type: "password", autoComplete: "new-password" }]} /></div>
    </div>
  );
}
