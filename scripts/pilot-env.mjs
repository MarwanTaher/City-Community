import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const info = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
);
const url = new URL(info.API_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname))
  throw Error("Local Supabase required");
const publicKey = info.ANON_KEY || info.PUBLISHABLE_KEY;
if (!publicKey) throw Error("Missing local public client key");
writeFileSync(
  ".env.local",
  [
    "NEXT_PUBLIC_ACCOUNT_MODE=pilot",
    "NEXT_PUBLIC_SUPABASE_URL=" + url.origin,
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=" + publicKey,
    "",
  ].join("\n"),
  { flag: "wx", mode: 0o600 },
);
console.log(
  "Created .env.local for the local pilot. Restart the Next.js server.",
);
