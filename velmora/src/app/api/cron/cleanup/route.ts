import { service } from "@/lib/server";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorised", { status: 401 });
  const { data, error } = await service().rpc("cleanup_jobs");
  return error ? new Response("Failed", { status: 500 }) : Response.json({ expired: data });
}
