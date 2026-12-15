import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { existsSync, rmSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
test.beforeAll(() => {
  for (const suffix of ["", "-wal", "-shm"])
    rmSync(".demo/pilot-e2e.sqlite" + suffix, { force: true });
});
const password = "Oakwood-local-42!";
async function login(page: Page, name: string) {
  await page.goto("/account");
  await page.getByLabel("Email", { exact: true }).fill(name + "@oakwood.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Acting as")).toBeVisible();
}
async function account(name: string) {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await client.auth.signInWithPassword({
    email: name + "@oakwood.test",
    password,
  });
  expect(result.error).toBeNull();
  return { client, token: result.data.session!.access_token };
}
test("real sessions isolate buildings, concurrent redemption and move-out", async ({
  request,
}) => {
  const alex = await account("alex"),
    sam = await account("sam"),
    jess = await account("jess"),
    admin = await account("operator");
  const registration = await sam.client.auth.signUp({email:"outside@oakwood.test",password});
  expect(registration.error?.message).toMatch(/signup|sign.?up|registration/i);
  const bulletin = async (token: string, extra = {}) =>
    request.get("/api/demo", {
      headers: { authorization: "Bearer " + token, ...extra },
    });
  expect((await request.get("/api/demo")).status()).toBe(401);
  expect((await bulletin(sam.token, { "x-block-actor": "4" })).status()).toBe(
    401,
  );
  expect(
    (await (await bulletin(alex.token)).json()).posts.some(
      (p: { id: number }) => p.id === 2,
    ),
  ).toBe(true);
  expect(
    (await (await bulletin(sam.token)).json()).posts.some(
      (p: { id: number }) => p.id === 2,
    ),
  ).toBe(false);
  const action = (token: string, data: object) =>
    request.post("/api/demo", {
      headers: { authorization: "Bearer " + token, "x-demo-action": "1" },
      data,
    });
  const privateText = "Alex’s private resident conversation";
  const requestResult = await action(alex.token, { action: "contact", to: 8 });
  expect(requestResult.ok()).toBe(true);
  const thread = (await requestResult.json()).contacts.find(
    (c: { recipient: number }) => c.recipient === 8,
  );
  expect(
    (await action(sam.token, { action: "allowContact", id: thread.id })).ok(),
  ).toBe(true);
  expect(
    (
      await action(alex.token, {
        action: "direct",
        id: thread.id,
        body: privateText,
      })
    ).ok(),
  ).toBe(true);
  expect(
    (await (await bulletin(alex.token)).json()).direct.some(
      (m: { body: string }) => m.body === privateText,
    ),
  ).toBe(true);
  const cafe = await (
    await bulletin(alex.token, { "x-block-actor": "4" })
  ).json();
  expect(cafe.person).toBe(4);
  expect(cafe.direct).toHaveLength(0);
  expect(cafe.contacts).toHaveLength(0);
  const issue = await admin.client.rpc("community_access", {
    command: "issue",
    payload: { community: 3 },
  });
  expect(issue.error).toBeNull();
  const attempts = await Promise.all(
    [sam, jess].map((a) =>
      a.client.rpc("community_access", {
        command: "redeem",
        payload: issue.data,
      }),
    ),
  );
  expect(attempts.filter((x) => !x.error)).toHaveLength(1);
  const winner = attempts[0].error ? jess : sam;
  expect(
    (await (await bulletin(winner.token)).json()).posts.some(
      (p: { id: number }) => p.id === 2,
    ),
  ).toBe(true);
  const remove = await admin.client.rpc("community_access", {
    command: "remove",
    payload: { person: winner === sam ? 8 : 7, community: 3 },
  });
  expect(remove.error).toBeNull();
  expect(
    (await (await bulletin(winner.token)).json()).posts.some(
      (p: { id: number }) => p.id === 2,
    ),
  ).toBe(false);
  const other = await account("alex");
  expect(
    (await other.client.auth.signOut({ scope: "others" })).error,
  ).toBeNull();
  expect((await bulletin(alex.token)).status()).toBe(401);
  expect((await bulletin(other.token)).status()).toBe(200);
});
test("propose, approve, invite and join from the browser", async ({
  browser,
}) => {
  const resident = await browser.newPage(),
    op = await browser.newPage(),
    neighbor = await browser.newPage();
  const name = "House " + Date.now();
  await login(resident, "alex");
  await resident.getByLabel("Parent community").selectOption("2");
  await resident.getByLabel("Community name", { exact: true }).fill(name);
  await resident
    .getByLabel("Which street or building does it cover?")
    .fill("Numbers 20–24");
  await resident.getByRole("button", { name: "Submit proposal" }).click();
  await expect(resident.getByText(name + " · Pending")).toBeVisible();
  await login(op, "operator");
  await op
    .getByRole("button", { name: "Approve " + name, exact: true })
    .click();
  await expect(op.getByText(name + " · Approved")).toBeVisible();
  await op.getByLabel("Invite to").selectOption({ label: name });
  await op.getByRole("button", { name: "Create one-time invitation" }).click();
  const code = await op.locator("output").innerText();
  await login(neighbor, "sam");
  await neighbor.getByLabel("Invitation code", { exact: true }).fill(code);
  await neighbor.getByRole("button", { name: "Redeem invitation" }).click();
  await expect(
    neighbor.getByText(name + " · Building", { exact: true }),
  ).toBeVisible();
  await resident.close();
  await op.close();
  await neighbor.close();
});
test("managers share the cafe profile and keep personal inboxes separate", async ({
  browser,
}) => {
  const first = await browser.newPage(),
    second = await browser.newPage();
  await login(first, "alex");
  await first.getByLabel("Acting as").selectOption("4");
  await first.getByLabel("About the business").fill("Local courtyard venue");
  await first.getByRole("button", { name: "Save business profile" }).click();
  await expect(first.getByText("Saved", { exact: true })).toBeVisible();
  await login(second, "priya");
  await second.getByLabel("Acting as").selectOption("4");
  await expect(second.getByLabel("About the business")).toHaveValue(
    "Local courtyard venue",
  );
  await second.getByRole("link", { name: "Open bulletin" }).click();
  await expect(second.locator(".headEnd .identity")).toContainText("Juniper");
  await second.locator(".headEnd .identity").click();
  await second.getByLabel("Acting as").selectOption("");
  await expect(
    second.getByRole("heading", { name: "Priya Shah" }),
  ).toBeVisible();
  await first.close();
  await second.close();
});
test("recover through the local email inbox", async ({ page, request }) => {
  await page.goto("/account");
  await page.getByText("Forgot password?").click();
  await page.getByLabel("Recovery email").fill("leo@oakwood.test");
  await page.getByRole("button", { name: "Send recovery email" }).click();
  const mailbox = "http://127.0.0.1:54324/api/v1";
  let messageId = "";
  await expect
    .poll(async () => {
      const r = await request.get(mailbox + "/messages");
      const list = await r.json();
      messageId =
        list.messages?.find((m: { To: { Address: string }[] }) =>
          m.To.some((t) => t.Address === "leo@oakwood.test"),
        )?.ID || "";
      return Boolean(messageId);
    })
    .toBe(true);
  const mail = await (
    await request.get(mailbox + "/message/" + messageId)
  ).json();
  const match = String(mail.HTML).match(/href="([^"]+#recovery_token=[^"]+)"/);
  expect(match).not.toBeNull();
  const target=new URL(match![1]);
  expect(target.origin+target.pathname).toBe("http://127.0.0.1:3219/account");
  await page.goto(target.toString());
  await expect(page.getByLabel("New password").or(page.locator(".account").getByRole("alert"))).toBeVisible();
  expect(await page.locator(".account").getByRole("alert").allTextContents()).toEqual([]);
  await page.getByLabel("New password").fill("New-local-passphrase-42");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(
    page.getByText("Password changed.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out this device" }).click();
  await page.getByLabel("Email", { exact: true }).fill("leo@oakwood.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("New-local-passphrase-42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Acting as")).toBeVisible();
});
