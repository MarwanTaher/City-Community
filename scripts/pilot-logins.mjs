import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const info = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], {
  encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
}));
const url = new URL(info.API_URL);
if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname))
  throw Error("Run this command against a local Supabase instance.");

const client = createClient(url.origin, info.SERVICE_ROLE_KEY || info.SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const handles = ["lender", "borrower", "maker", "pianist", "steward", "reader", "customer", "operator"];
const { data, error } = await client.auth.admin.listUsers({ perPage: 1000 });
if (error) throw Error("Could not read the local fixture accounts.");
const accounts = handles.map(handle => {
  const email = handle + "@example.test";
  const user = data.users.find(user => user.email === email);
  if (!user) throw Error("Missing local fixture " + email + ". Check the seed data.");
  return { id: user.id, email };
});
mkdirSync(".demo", { recursive: true, mode: 0o700 });
const passwords = {};
for (const { id, email } of accounts) {
  const password = randomBytes(24).toString("base64url");
  const { error } = await client.auth.admin.updateUserById(id, { password });
  if (error) throw Error("Could not update " + email + ". Rerun pilot:logins to regenerate the complete set.");
  passwords[email] = password;
}
const temporary = ".demo/pilot-logins-" + randomUUID() + ".json";
writeFileSync(temporary, JSON.stringify(passwords, null, 2) + "\n", { mode: 0o600, flag: "wx" });
renameSync(temporary, ".demo/pilot-logins.json");
console.log("Local test credentials are in .demo/pilot-logins.json.");
