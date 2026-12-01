import { requireUser } from "@/lib/server/auth";
import { cloudinaryEnv, sign } from "@/lib/server/cloudinary";

// Deletes an uploaded image. Only images inside the user's own folder can be removed.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const env = cloudinaryEnv();
  if (!env) return Response.json({ error: "Cloudinary is not configured" }, { status: 500 });

  const { publicId } = (await req.json().catch(() => ({}))) as { publicId?: string };
  if (!publicId || !publicId.startsWith(`${env.folder}/${user.uid}/`)) {
    return Response.json({ error: "Invalid image" }, { status: 400 });
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = sign({ public_id: publicId, timestamp }, env.apiSecret);
  const body = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: env.apiKey, signature });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudName}/image/destroy`, { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  return Response.json(data, { status: res.ok ? 200 : 502 });
}
