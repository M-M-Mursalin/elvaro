import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { MediaActions, MediaUpload } from "@/components/admin/Controls";
import { Empty, Title } from "@/components/admin/ui";

export const metadata = { title: "Media library" };
export default async function Media() {
  await requireStaff("content");
  const { data } = await (await userClient()).from("media").select("*").order("created_at", { ascending: false }).limit(300);
  return (
    <>
      <Title sub="JPG, PNG, WEBP or AVIF up to 5 MB." actions={<MediaUpload />}>Media library</Title>
      {!data?.length ? <div className="a-card"><Empty>No uploads yet.</Empty></div> : <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {data.map((m) => <figure key={m.id} className="a-card !p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.url} alt={m.name} loading="lazy" className="aspect-square w-full rounded bg-[#ede7dd] object-contain" />
          <figcaption className="mt-1 truncate text-xs">{m.name} · {Math.round(m.size / 1024)} KB</figcaption><MediaActions id={m.id} url={m.url} />
        </figure>)}
      </div>}
    </>
  );
}
