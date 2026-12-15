import { NextRequest, NextResponse } from "next/server";
import {
  openDB,
  one,
  snapshot,
  createSession,
  run,
} from "../../../lib/database";
import { pilotBulletin } from "../../../features/account/bridge";
import { mutate } from "../../../lib/actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookie = "block_demo";
function local(req: NextRequest) {
  return (
    ["localhost", "127.0.0.1", "[::1]"].includes(req.nextUrl.hostname) &&
    (!req.headers.get("origin") ||
      req.headers.get("origin") === req.nextUrl.origin ||
      req.headers.get("origin") === "http://" + req.headers.get("host"))
  );
}
async function handle(req: NextRequest, write: boolean) {
  if (process.env.NEXT_PUBLIC_ACCOUNT_MODE === "pilot")
    return pilotBulletin(req, write);
  if (!local(req))
    return NextResponse.json({ error: "Local demo only." }, { status: 403 });
  const db = openDB();
  try {
    let token = req.cookies.get(cookie)?.value || "";
    let session = one(db, "SELECT person FROM sessions WHERE token=?", token);
    const input = write ? await req.json() : {};
    if (write && req.headers.get("x-demo-action") !== "1")
      return NextResponse.json({ error: "Invalid request" }, { status: 403 });
    const person =
      input.action === "switch"
        ? Number(input.person)
        : Number(session?.person || 1);
    if (!session || input.action === "switch") {
      if (session) run(db, "DELETE FROM sessions WHERE token=?", token);
      token = createSession(db, person);
    }
    if (write && input.action !== "switch") mutate(db, person, input);
    const response = NextResponse.json(snapshot(db, person), {
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(cookie, token, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
    });
    return response;
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Request failed." },
      { status: 400 },
    );
  } finally {
    db.close();
  }
}
export const GET = (req: NextRequest) => handle(req, false);
export const POST = (req: NextRequest) => handle(req, true);
