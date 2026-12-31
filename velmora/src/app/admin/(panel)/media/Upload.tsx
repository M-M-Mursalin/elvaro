"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useState } from "react";
import { record, signUpload } from "./actions";

const types: Record<string, [string, string]> = {
  png: ["image", "image/png"], jpg: ["image", "image/jpeg"], jpeg: ["image", "image/jpeg"], webp: ["image", "image/webp"],
  avif: ["image", "image/avif"], ico: ["image", "image/x-icon"], mp4: ["video", "video/mp4"], webm: ["video", "video/webm"],
  glb: ["model", "model/gltf-binary"], woff2: ["font", "font/woff2"],
};

/** PNG, JPEG and WebP are resized to max 2048px WebP; transparency is kept. */
async function prepare(file: File) {
  let ext = file.name.split(".").pop()!.toLowerCase();
  if (!["png", "jpg", "jpeg", "webp"].includes(ext)) return { body: file as Blob, ext, width: null, height: null };
  const img = await createImageBitmap(file);
  const k = Math.min(1, 2048 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * k));
  canvas.height = Math.max(1, Math.round(img.height * k));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.9));
  let body: Blob = file;
  if (out?.type === "image/webp") { body = out; ext = "webp"; }
  return { body, ext, width: body === file ? img.width : canvas.width, height: body === file ? img.height : canvas.height };
}

export default function Upload({ id, folder = null, label }: { id?: string; folder?: string | null; label: string }) {
  const [status, setStatus] = useState("");
  async function send(list: FileList) {
    const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    const failed: string[] = [];
    for (const f of Array.from(list)) {
      setStatus(`Uploading ${f.name}…`);
      try {
        const p = await prepare(f);
        const t = types[p.ext];
        if (!t) throw new Error("file type not allowed");
        const path = `${t[0]}/${crypto.randomUUID()}.${p.ext}`;
        const signed = await signUpload(path); // the session cookie is not readable here, so the server authorises the upload
        if (!signed) throw new Error("not authorised");
        const { error } = await db.storage.from("media").uploadToSignedUrl(path, signed, p.body, { contentType: t[1], cacheControl: "31536000" });
        if (error) throw error;
        const message = await record({ id, folder, name: f.name, path, width: p.width, height: p.height });
        if (message) throw new Error(message);
      } catch (e) { failed.push(`${f.name}: ${(e as Error).message}`); }
    }
    setStatus(failed.join("; ") || "Done");
  }
  return (
    <label className="block text-sm">{label}
      <input type="file" multiple={!id} accept={Object.keys(types).map((e) => "." + e).join()}
        onChange={(e) => { if (e.target.files?.length) void send(e.target.files); }} />
      <span role="status">{status}</span>
    </label>
  );
}
