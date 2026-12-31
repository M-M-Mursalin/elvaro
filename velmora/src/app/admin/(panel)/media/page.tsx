import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import Upload from "./Upload";
import { addFolder, remove, saveAlt } from "./actions";

type Query = { folder?: string; q?: string; page?: string; error?: string };

export default async function Media({ searchParams }: { searchParams: Promise<Query> }) {
  const { db } = await requireAdmin();
  const { folder, q = "", page = "1", error } = await searchParams;
  const n = Math.max(1, Number(page) || 1);
  let query = db.from("media_assets").select("*", { count: "exact" }).order("created_at", { ascending: false })
    .range((n - 1) * 24, n * 24 - 1);
  if (folder) query = query.eq("folder_id", folder);
  if (q) query = query.ilike("file_name", `%${q}%`);
  const [{ data: assets, count }, { data: folders }] = await Promise.all([query, db.from("media_folders").select("id,name").order("name")]);
  const href = (o: Query) => ({ pathname: "/admin/media", query: { ...(folder && { folder }), ...(q && { q }), ...o } });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Media library</h1>
      {error && <p role="alert" className="text-red-700">That file is in use by the site or a published release, so it was not deleted.</p>}
      <nav className="flex flex-wrap gap-3">
        <Link href="/admin/media">All</Link>
        {folders?.map((f) => <Link key={f.id} href={{ query: { folder: f.id } }} className={f.id === folder ? "font-bold" : ""}>{f.name}</Link>)}
      </nav>
      <div className="grid gap-3 md:grid-cols-3">
        <form action={addFolder} className="flex gap-2"><input name="name" placeholder="New folder" required /><button>Add</button></form>
        <form className="flex gap-2">{folder && <input type="hidden" name="folder" value={folder} />}
          <input name="q" defaultValue={q} placeholder="Search file name" /><button>Search</button></form>
        <Upload folder={folder ?? null} label="Upload files (max 25 MB each)" />
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {assets?.map((a) => {
          const url = db.storage.from("media").getPublicUrl(a.path).data.publicUrl;
          return (
            <li key={a.id} className="space-y-2 rounded-lg bg-white p-3 shadow-sm">
              {a.kind === "image" ? <img src={url} alt={a.alt_text} loading="lazy" className="h-40 w-full object-contain" />
                : a.kind === "video" ? <video src={url} controls preload="metadata" className="h-40 w-full" />
                : <p className="grid h-40 place-items-center uppercase">{a.kind}</p>}
              <p className="truncate text-sm">{a.file_name} · {Math.ceil(a.size_bytes / 1024)} KB</p>
              <form key={a.updated_at} action={saveAlt} className="space-y-1">
                <input type="hidden" name="id" value={a.id} />
                <input name="en" defaultValue={a.alt_text} placeholder="Description (English)" />
                <input name="bn" lang="bn" defaultValue={a.i18n?.bn?.alt_text} placeholder="বিবরণ (বাংলা)" />
                <button>Save</button>
              </form>
              <Upload id={a.id} label="Replace" />
              <details><summary>Delete</summary>
                <form action={remove}><input type="hidden" name="id" value={a.id} /><button className="bg-red-700">Confirm delete</button></form>
              </details>
            </li>
          );
        })}
      </ul>
      {!assets?.length && <p>No files here yet.</p>}
      <div className="flex gap-4">
        {n > 1 && <Link href={href({ page: String(n - 1) })}>Previous</Link>}
        {n * 24 < (count ?? 0) && <Link href={href({ page: String(n + 1) })}>Next</Link>}
      </div>
    </div>
  );
}
