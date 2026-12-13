import { GET as render } from "../route.js";

/**
 * Same Blink icon at a path that ends in .png (e.g. /api/actions/icon/door.png). Blink inspectors check the file
 * extension, so the Action's icon URL uses this form. Returns image/png.
 */
export async function GET(req, { params }) {
  const file = String((await params).file || "door.png");
  const v = file.replace(/\.png$/i, "").replace(/[^a-z]/gi, "") || "door";
  const u = new URL(req.url);
  return render(new Request(u.origin + "/api/actions/icon?v=" + v));
}
