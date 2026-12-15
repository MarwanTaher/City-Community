import { createClient, type SupabaseClient } from "@supabase/supabase-js";
export const pilot = process.env.NEXT_PUBLIC_ACCOUNT_MODE === "pilot";
let client: SupabaseClient | undefined;
export function authClient() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key)
      throw Error("Pilot configuration is missing. See docs/accounts.md.");
    client = createClient(url, key, {
      auth: { flowType: "pkce", detectSessionInUrl: false },
    });
  }
  return client;
}
export async function bulletinFetch(input: RequestInit = {}) {
  const headers = new Headers(input.headers);
  if (pilot) {
    const { data } = await authClient().auth.getSession();
    if (!data.session) {
      location.replace("/account");
      throw Error("Sign in to continue.");
    }
    headers.set("authorization", "Bearer " + data.session.access_token);
    const actor = sessionStorage.getItem("block.actor");
    if (actor) headers.set("x-block-actor", actor);
  }
  const r = await fetch("/api/demo", { ...input, headers, cache: "no-store" });
  if (pilot && r.status === 401) location.replace("/account");
  return r;
}
export type Community = {
  id: number;
  name: string;
  kind: string;
  parent: number | null;
};
export type Business = {
  id: number;
  display_name: string;
  bio: string;
  kind: string;
};
export type Workspace = {
  user: {
    id: number;
    name: string;
    bio: string;
    photo: string;
    operator: boolean;
  };
  canDelegate: boolean;
  managers: { id: number; name: string; owner: boolean }[];
  actor: Business | null;
  organizations: Business[];
  groups: Community[];
  availableGroups: Community[];
  neighbors: { id: number; name: string; bio: string; photo: string }[];
  directory: (Business & {
    services: { id: number; name: string; details: string }[];
  })[];
  members: { person: number; name: string; community: number }[];
  proposals: {
    id: number;
    parent: number;
    name: string;
    boundary: string;
    status: string;
    reason: string | null;
  }[];
};
