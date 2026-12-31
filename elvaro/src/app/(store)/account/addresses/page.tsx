import { requireUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { ActionForm, type FieldDef } from "@/components/store/AuthForm";
import { deleteAddress, saveAddress } from "@/app/actions/account";
import { DISTRICTS } from "@/lib/bd";

type Row = Record<string, string | boolean>;
const fields = (a: Row = {}): FieldDef[] => [
  { name: "label", label: "Label", value: (a.label as string) ?? "Home" }, { name: "name", label: "Full name", value: a.name as string }, { name: "phone", label: "Mobile", type: "tel", value: a.phone as string },
  { name: "district", label: "District", options: DISTRICTS, value: a.district as string }, { name: "city", label: "City / Thana", value: a.city as string }, { name: "line1", label: "Address", value: a.line1 as string },
  { name: "postal", label: "Postal code", value: a.postal as string, required: false }, { name: "is_default", label: "Use as default", type: "checkbox", value: a.is_default ? "on" : "" },
];
export default async function Addresses() {
  await requireUser("/account/addresses");
  const { data } = await (await userClient()).from("addresses").select("*").order("is_default", { ascending: false });
  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div>
        <h2 className="mb-3 text-lg">Saved addresses</h2>
        {!data?.length && <p className="text-muted">None yet.</p>}
        {data?.map((a) => (
          <div key={a.id} className="mb-3 border border-line p-4 text-sm leading-6">
            <b>{a.label}{a.is_default ? " · Default" : ""}</b><p>{a.name}, {a.phone}<br />{a.line1}, {a.city}, {a.district}</p>
            <details className="mt-2"><summary className="underline">Edit</summary><div className="mt-3"><ActionForm action={saveAddress} submit="Save" hidden={{ id: a.id }} fields={fields(a)} /></div></details>
            <form action={deleteAddress} className="mt-2"><input type="hidden" name="id" value={a.id} /><button className="underline">Delete</button></form>
          </div>
        ))}
      </div>
      <div><h2 className="mb-3 text-lg">Add an address</h2><ActionForm action={saveAddress} submit="Add address" fields={fields()} /></div>
    </div>
  );
}
