import { requireUser } from "@/lib/server/auth";
import { cloudinaryEnv, sign } from "@/lib/server/cloudinary";

// Returns a short-lived signature so the browser can upload straight to Cloudinary
// without ever seeing the API secret. Only signed-in, allowed users get one.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const env = cloudinaryEnv();
  if (!env) return Response.json({ error: "Cloudinary is not configured" }, { status: 500 });

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${env.folder}/${user.uid}`;
  const signature = sign({ folder, timestamp }, env.apiSecret);
  return Response.json({ cloudName: env.cloudName, apiKey: env.apiKey, folder, timestamp, signature });
}
