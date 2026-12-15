import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("Step 2 and 3 Postgres access policies and workflows", async (t) => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('app.sid',true))$$;`);
    for (const f of [
      "202612150001_identity.sql",
      "202612150002_community_management.sql",
    ])
      await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
    const uid = (id: number) =>
      "00000000-0000-4000-8000-" + String(id).padStart(12, "0");
    for (const id of [1, 2, 3, 11]) {
      await db.query("insert into auth.users values($1)", [uid(id)]);
      await db.query("insert into auth.sessions values($1,$2)", [
        uid(50 + id),
        uid(id),
      ]);
      await db.query(
        "insert into block.people(id,account,display_name,operator) values($1,$2,$3,$4)",
        [id, uid(id), "Neighbor " + id, id === 11],
      );
    }
    await db.exec(
      "insert into block.communities(name,kind,parent) values('Oakwood','Neighborhood',null),('Maple','Street',1),('House A','Building',2);insert into block.members values(1,2),(2,2),(1,3),(3,1);insert into block.organizations(id,display_name,kind) values(4,'Cafe','Venue');insert into block.managers values(1,4,true),(2,4,false);insert into block.org_groups values(4,2)",
    );
    async function login(id: number) {
      await db.exec("reset role");
      await db.query(
        "select set_config('app.uid',$1,false),set_config('app.sid',$2,false)",
        [uid(id), uid(50 + id)],
      );
      await db.exec("set role authenticated");
    }
    async function cmd(fn: string, op: string, p: object) {
      return (
        await db.query<{ v: any }>("select public." + fn + "($1,$2::jsonb) v", [
          op,
          JSON.stringify(p),
        ])
      ).rows[0].v;
    }
    const manage = (op: string, p: object) => cmd("manage_community", op, p);
    const access = (op: string, p: object) => cmd("community_access", op, p);
    const workspace = async (actor: number | null = null) =>
      (
        await db.query<{ v: any }>("select public.account_workspace($1) v", [
          actor,
        ])
      ).rows[0].v;
    await t.test(
      "resident, managing business and unrelated user have separate permissions",
      async () => {
        await login(1);
        assert.deepEqual(
          (await workspace()).groups.map((g: { id: number }) => g.id),
          [2, 3],
        );
        await manage("profile", { name: "Demo Volunteer", bio: "Local volunteer" });
        await manage("organization", {
          org: 4,
          name: "Demo Corner Café",
          bio: "Hosted events",
        });
        await manage("service", {
          org: 4,
          name: "Courtyard",
          details: "Music venue",
        });
        await login(2);
        assert.equal((await workspace(4)).actor.display_name, "Demo Corner Café");
        assert.equal((await workspace(4)).directory[0].services.length, 1);
        assert.equal((await workspace()).actor, null);
        await assert.rejects(manage("grant_manager", { org: 4, person: 3 }));
        await login(1);
        await manage("remove_manager", { org: 4, person: 2 });
        await login(2);
        await assert.rejects(workspace(4));
        await login(1);
        await manage("grant_manager", { org: 4, person: 2 });
        await login(2);
        await workspace(4);
        await login(3);
        assert.equal((await workspace()).neighbors.length, 1);
        await assert.rejects(workspace(4));
        await assert.rejects(manage("organization", { org: 4, name: "Other" }));
        await assert.rejects(db.query("select * from block.people"));
        await assert.rejects(access("issue", { community: 3 }));
      },
    );
    await t.test("approval, rejection and duplicate protection", async () => {
      await login(1);
      await manage("propose", {
        parent: 2,
        name: "House B",
        boundary: "No. 20",
      });
      await assert.rejects(
        manage("propose", { parent: 2, name: " house b ", boundary: "same" }),
      );
      await manage("propose", {
        parent: 2,
        name: "Elsewhere",
        boundary: "Outside area",
      });
      await assert.rejects(manage("approve", { id: 1 }));
      await login(11);
      await manage("approve", { id: 1 });
      const q = (await workspace()).proposals;
      await manage("reject", {
        id: q.find((p: { name: string }) => p.name === "Elsewhere").id,
        reason: "Outside the pilot street",
      });
      await assert.rejects(manage("approve", { id: 1 }));
      await login(1);
      assert.ok(
        (await workspace()).groups.some(
          (g: { name: string }) => g.name === "House B",
        ),
      );
    });
    await t.test(
      "invites, expired codes and revocation without signing out",
      async () => {
        await login(11);
        const { code } = await access("issue", { community: 3 });
        await login(2);
        await access("redeem", { code });
        await assert.rejects(access("redeem", { code }));
        await login(11);
        await access("remove", { person: 2, community: 3 });
        const expired = await access("issue", { community: 3 });
        await db.exec(
          "reset role;update block.invites set expires=now()-interval '1 minute'",
        );
        await login(2);
        await assert.rejects(access("redeem", expired));
        assert.ok(
          !(await workspace()).groups.some((g: { id: number }) => g.id === 3),
        );
      },
    );
    await t.test(
      "signed-out device loses access with the same claims",
      async () => {
        await login(1);
        await workspace();
        await db.exec("reset role");
        await db.query("delete from auth.sessions where user_id=$1", [uid(1)]);
        await login(1);
        await assert.rejects(workspace());
      },
    );
  } finally {
    await db.close();
  }
});
