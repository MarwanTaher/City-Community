import { createClient } from "@supabase/supabase-js";
import { resolve } from "node:path";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { mutate } from "../../lib/actions";
import { openDB, run, snapshot } from "../../lib/database";
import type { Workspace } from "./client";
const noStore = { "Cache-Control": "private, no-store" };
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: noStore });
export async function pilotBulletin(req: NextRequest, write: boolean) {
  const token = req.headers.get("authorization");
  if (!token?.startsWith("Bearer "))
    return reply({ error: "Sign in to continue." }, 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key)
    return reply({ error: "Pilot configuration unavailable." }, 503);
  const actor = req.headers.get("x-block-actor");
  if (actor && (!Number.isSafeInteger(Number(actor)) || Number(actor) < 1))
    return reply({ error: "Invalid acting identity." }, 400);
  const client = createClient(url, key, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.rpc("account_workspace", {
    actor: actor ? Number(actor) : null,
  });
  if (error)
    return reply({ error: "Account or acting identity unavailable." }, 401);
  const w = data as Workspace;
  const input = write ? await req.json() : {};
  if (
    write &&
    (!req.headers.has("x-demo-action") ||
      ["switch", "invite", "redeem", "propose", "approveGroup"].includes(
        input.action,
      ))
  )
    return reply({ error: "Manage access in your account workspace." }, 403);
  // Membership belongs to PostgreSQL. Rebuild the acting identity's local projection on every request.
  // Use a separate bulletin database so switching fictional identities cannot touch authenticated records.
  if (
    input.action === "contact" &&
    ![...w.neighbors, ...w.directory].some((p) => p.id === Number(input.to))
  )
    return reply(
      { error: "Choose a neighbor or organization in a shared community." },
      403,
    );
  const db = openDB(
    resolve(
      ".demo",
      process.env.PILOT_E2E === "1"
        ? "pilot-e2e.sqlite"
        : "pilot-bulletin.sqlite",
    ),
  );
  try {
    const identity = w.actor?.id ?? w.user.id;
    const people = [
      ...w.neighbors,
      w.user,
      ...w.directory.map((o) => ({
        id: o.id,
        name: o.display_name,
        bio: o.bio,
      })),
    ];
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const p of people)
        run(
          db,
          "INSERT INTO people(id,name,bio,initials,color) VALUES(?,?,?,?,'mint') ON CONFLICT(id) DO UPDATE SET name=excluded.name,bio=excluded.bio,initials=excluded.initials",
          p.id,
          p.name,
          p.bio,
          p.name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join(""),
        );
      run(db, "DELETE FROM membership WHERE person=?", identity);
      for (const g of w.groups) {
        // Local legacy schema has a global unique name. Namespace internal mirror names; display names come from Postgres.
        run(
          db,
          "INSERT INTO groups_(id,name,level,parent) VALUES(?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET name=excluded.name,level=excluded.level",
          g.id,
          "community-" + g.id,
          g.kind,
        );
        run(db, "INSERT INTO membership VALUES(?,?)", identity, g.id);
      }
      for (const g of w.groups)
        run(
          db,
          "UPDATE groups_ SET parent=(SELECT id FROM groups_ WHERE id=?) WHERE id=?",
          g.parent,
          g.id,
        );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    if (write) mutate(db, identity, input);
    const state = snapshot(db, identity),
      names = new Map(w.groups.map((g) => [g.id, g.name]));
    state.groups = state.groups.map((g) => ({
      ...g,
      name: names.get(Number(g.id))!,
      parent: w.groups.find((x) => x.id === g.id)?.parent ?? null,
    }));
    state.posts = state.posts.map((p) => ({
      ...p,
      community: names.get(Number(p.space))!,
    }));
    const posts = new Set(state.posts.map((p) => p.id));
    state.agreements = state.agreements.filter((a) => posts.has(a.post));
    const agreements = new Set(state.agreements.map((a) => a.id));
    state.messages = state.messages.filter((m) => agreements.has(m.agreement));
    state.invites = [];
    state.proposals = [];
    // Display names only. Account emails, manager lists and membership rosters never enter a neighbor's profile.
    const visiblePeople = new Set([identity, ...people.map((p) => p.id)]);
    for (const items of [
      state.posts,
      state.offers,
      state.agreements,
      state.notes,
      state.messages,
      state.feedback,
      state.contacts,
      state.direct,
    ])
      for (const row of items)
        for (const k of ["author", "person", "helper", "recipient", "sender"])
          if (typeof row[k] === "number") visiblePeople.add(row[k]);
    state.people = state.people.filter((p) => visiblePeople.has(Number(p.id)));
    return reply(state);
  } catch (e) {
    return reply(
      { error: e instanceof Error ? e.message : "Request failed." },
      400,
    );
  } finally {
    db.close();
  }
}
