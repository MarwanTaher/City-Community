"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  authClient,
  pilot,
  type Workspace,
} from "../../features/account/client";
import "./style.css";
type Values = Record<string, string>;
function Entry({
  title,
  children,
  run,
}: {
  title: string;
  children: ReactNode;
  run: (v: Values) => Promise<void>;
}) {
  return (
    <form
      onSubmit={async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        await run(Object.fromEntries(new FormData(form)) as Values);
      }}
    >
      {children}
      <button className="primary">{title}</button>
    </form>
  );
}
function Field({
  label,
  name,
  type = "text",
  value = "",
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input type={type} name={name} defaultValue={value} required={required} />
    </label>
  );
}
async function photoData(file: File) {
  if (!file.type.startsWith("image/") || file.size > 5_000_000)
    throw Error("Choose an image under 5 MB.");
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 144;
    const side = Math.min(img.width, img.height);
    canvas
      .getContext("2d")!
      .drawImage(
        img,
        (img.width - side) / 2,
        (img.height - side) / 2,
        side,
        side,
        0,
        0,
        144,
        144,
      );
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    img.close();
  }
}
export default function Account() {
  const [w, set] = useState<Workspace | null>(null),
    [ready, readySet] = useState(false),
    [busy, B] = useState(false),
    [message, M] = useState(""),
    [error, E] = useState(""),
    [reset, R] = useState(false),
    [photo, Photo] = useState(""),
    [code, Code] = useState("");
  async function load(actor = sessionStorage.getItem("block.actor")) {
    const c = authClient();
    if (!(await c.auth.getSession()).data.session) {
      set(null);
      return;
    }
    const { data, error } = await c.rpc("account_workspace", {
      actor: actor ? Number(actor) : null,
    });
    if (error) {
      set(null);
      throw Error(error.message);
    }
    set(data);
    Photo(data.user.photo);
  }
  useEffect(() => {
    if (!pilot) {
      readySet(true);
      return;
    }
    let live = true;
    const openAccount = async () => {
      try {
        const token = new URLSearchParams(location.hash.slice(1)).get(
          "recovery_token",
        );
        if (token) {
          E("");
          M("");
          history.replaceState(null, "", "/account");
          const { error } = await authClient().auth.verifyOtp({
            token_hash: token,
            type: "recovery",
          });
          if (error) throw error;
          R(true);
          sessionStorage.removeItem("block.actor");
        }
        try {
          await load();
        } catch (e) {
          if (!sessionStorage.getItem("block.actor")) throw e;
          sessionStorage.removeItem("block.actor");
          await load(null);
        }
      } catch (e) {
        if (live) E((e as Error).message);
      } finally {
        if (live) readySet(true);
      }
    };
    void openAccount();
    window.addEventListener("hashchange", openAccount);
    return () => {
      window.removeEventListener("hashchange", openAccount);
      live = false;
    };
  }, []);
  async function task(fn: () => Promise<void>, note = "") {
    B(true);
    E("");
    M("");
    try {
      await fn();
      M(note);
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  function command(
    rpc: "community_access" | "manage_community",
    command: string,
    payload: Record<string, unknown>,
    note = "Saved",
  ) {
    return task(async () => {
      const { data, error } = await authClient().rpc(rpc, { command, payload });
      if (error) throw error;
      if (command === "issue") Code(data.code);
      await load();
    }, note);
  }
  const auth = () => authClient().auth;
  const feedback = (
    <>
      <p aria-live="polite" className="accountStatus">
        {busy ? "Saving…" : message}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
  if (!pilot)
    return (
      <main className="account">
        <h1>Local demo</h1>
        <a href="/">Open the demo bulletin</a>
        <p>
          The authenticated workspace uses the pilot setup in docs/accounts.md.
        </p>
      </main>
    );
  if (!ready)
    return (
      <main className="account">
        <h1>Opening your account…</h1>
      </main>
    );
  return (
    <main className="account">
      <header>
        <b>On Our Block.</b>
        {w && !reset && <a href="/">Open bulletin →</a>}
      </header>
      {feedback}
      <fieldset disabled={busy}>
        <legend className="sr">Account workspace</legend>
        {!w && !reset ? (
          <>
            <h1>Resident sign-in</h1>
            <p>Use your Oakwood account to see your communities.</p>
            <Entry
              title="Sign in"
              run={(v) =>
                task(async () => {
                  const { error } = await auth().signInWithPassword({
                    email: v.email,
                    password: v.password,
                  });
                  if (error) throw error;
                  sessionStorage.removeItem("block.actor");
                  await load(null);
                })
              }
            >
              <Field label="Email" name="email" type="email" />
              <Field label="Password" name="password" type="password" />
            </Entry>
            <details>
              <summary>Forgot password?</summary>
              <Entry
                title="Send recovery email"
                run={(v) =>
                  task(async () => {
                    const { error } = await auth().resetPasswordForEmail(
                      v.email,
                      { redirectTo: location.origin + "/account" },
                    );
                    if (error) throw error;
                  }, "Check your mailbox for a recovery link.")
                }
              >
                <Field label="Recovery email" name="email" type="email" />
              </Entry>
            </details>
          </>
        ) : reset ? (
          <>
            <h1>Choose a new password</h1>
            <Entry
              title="Save password"
              run={(v) =>
                task(async () => {
                  if (v.password.length < 8)
                    throw Error("Use at least eight characters.");
                  const { error } = await auth().updateUser({
                    password: v.password,
                  });
                  if (error) throw error;
                  R(false);
                  await load(null);
                }, "Password changed.")
              }
            >
              <Field label="New password" name="password" type="password" />
            </Entry>
          </>
        ) : (
          w && (
            <>
              <h1>{w.actor?.display_name || w.user.name}</h1>
              <label>
                Acting as
                <select
                  value={w.actor?.id || ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    void task(async () => {
                      await load(id);
                      if (id) sessionStorage.setItem("block.actor", id);
                      else sessionStorage.removeItem("block.actor");
                      Code("");
                    });
                  }}
                >
                  <option value="">Myself · {w.user.name}</option>
                  {w.organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <section>
                <h2>My communities</h2>
                {w.groups.map((g) => (
                  <p key={g.id}>
                    {g.name} · {g.kind}
                  </p>
                ))}
              </section>
              {!w.actor ? (
                <>
                  <section>
                    <h2>My profile</h2>
                    <p>Visible to residents who share a community with you.</p>
                    <Entry
                      key={w.user.id}
                      title="Save profile"
                      run={(v) =>
                        command("manage_community", "profile", { ...v, photo })
                      }
                    >
                      <Field
                        name="name"
                        label="Display name"
                        value={w.user.name}
                      />
                      <Field
                        name="bio"
                        label="About me"
                        value={w.user.bio}
                        required={false}
                      />
                      <label>
                        Profile photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              void task(async () =>
                                Photo(await photoData(file)),
                              );
                          }}
                        />
                      </label>
                      {photo && (
                        <>
                          <img
                            alt="Profile photo preview"
                            width={60}
                            height={60}
                            src={photo}
                          />
                          <button type="button" onClick={() => Photo("")}>
                            Remove photo
                          </button>
                        </>
                      )}
                    </Entry>
                  </section>
                  <section>
                    <h2>Join a community</h2>
                    <Entry
                      title="Redeem invitation"
                      run={(v) =>
                        command(
                          "community_access",
                          "redeem",
                          v,
                          "Membership added.",
                        )
                      }
                    >
                      <Field name="code" label="Invitation code" />
                    </Entry>
                  </section>
                  <section>
                    <h2>Propose a community</h2>
                    <Entry
                      title="Submit proposal"
                      run={(v) =>
                        command(
                          "manage_community",
                          "propose",
                          v,
                          "Proposal submitted.",
                        )
                      }
                    >
                      <label>
                        Parent community
                        <select name="parent" required>
                          {w.groups
                            .filter((g) => g.kind !== "Building")
                            .map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <Field name="name" label="Community name" />
                      <Field
                        name="boundary"
                        label="Which street or building does it cover?"
                      />
                    </Entry>
                    {w.proposals.map((q) => (
                      <article key={q.id}>
                        <b>
                          {q.name} · {q.status}
                        </b>
                        <p>{q.boundary}</p>
                        {q.reason && <p>{q.reason}</p>}
                        {w.user.operator && q.status === "Pending" && (
                          <>
                            <button
                              className="secondary"
                              onClick={() =>
                                command("manage_community", "approve", {
                                  id: q.id,
                                })
                              }
                            >
                              Approve {q.name}
                            </button>
                            <Entry
                              title={"Reject " + q.name}
                              run={(v) =>
                                command("manage_community", "reject", {
                                  ...v,
                                  id: q.id,
                                })
                              }
                            >
                              <Field name="reason" label="Rejection reason" />
                            </Entry>
                          </>
                        )}
                      </article>
                    ))}
                  </section>
                  {w.user.operator && (
                    <section>
                      <h2>Membership administration</h2>
                      <Entry
                        title="Create one-time invitation"
                        run={(v) =>
                          command(
                            "community_access",
                            "issue",
                            v,
                            "Expires in 24 hours.",
                          )
                        }
                      >
                        <label>
                          Invite to
                          <select name="community">
                            {w.availableGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </Entry>
                      {code && (
                        <output aria-label="Invitation code">{code}</output>
                      )}
                      <details>
                        <summary>Remove a membership</summary>
                        <Entry
                          title="Confirm membership removal"
                          run={(v) => {
                            const [person, community] = v.membership.split(":");
                            return command(
                              "community_access",
                              "remove",
                              { person, community },
                              "Membership removed.",
                            );
                          }}
                        >
                          <label>
                            Resident and community
                            <select name="membership">
                              {w.members.map((m) => (
                                <option
                                  key={m.person + ":" + m.community}
                                  value={m.person + ":" + m.community}
                                >
                                  {m.name} ·{" "}
                                  {
                                    w.availableGroups.find(
                                      (g) => g.id === m.community,
                                    )?.name
                                  }
                                </option>
                              ))}
                            </select>
                          </label>
                        </Entry>
                      </details>
                    </section>
                  )}
                </>
              ) : (
                <section key={w.actor.id}>
                  <h2>Business profile</h2>
                  <Entry
                    title="Save business profile"
                    run={(v) =>
                      command("manage_community", "organization", {
                        ...v,
                        org: w.actor!.id,
                      })
                    }
                  >
                    <Field
                      label="Business name"
                      name="name"
                      value={w.actor.display_name}
                    />
                    <Field
                      label="About the business"
                      name="bio"
                      value={w.actor.bio}
                      required={false}
                    />
                  </Entry>
                  <h3>Managers</h3>
                  {w.managers.map((m) => (
                    <p key={m.id}>
                      {m.name} · {m.owner ? "Owner" : "Manager"}{" "}
                      {w.canDelegate && !m.owner && (
                        <button
                          onClick={() =>
                            command("manage_community", "remove_manager", {
                              org: w.actor!.id,
                              person: m.id,
                            })
                          }
                        >
                          Remove manager
                        </button>
                      )}
                    </p>
                  ))}
                  {w.canDelegate && (
                    <Entry
                      title="Authorize manager"
                      run={(v) =>
                        command("manage_community", "grant_manager", {
                          ...v,
                          org: w.actor!.id,
                        })
                      }
                    >
                      <label>
                        Resident
                        <select name="person" required>
                          {w.neighbors
                            .filter(
                              (n) => !w.managers.some((m) => m.id === n.id),
                            )
                            .map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    </Entry>
                  )}
                  <h3>Services</h3>
                  <Entry
                    title="Add service"
                    run={(v) =>
                      command("manage_community", "service", {
                        ...v,
                        org: w.actor!.id,
                      })
                    }
                  >
                    <Field name="name" label="Service name" />
                    <Field
                      name="details"
                      label="Service details"
                      required={false}
                    />
                  </Entry>
                </section>
              )}
              <section>
                <h2>Local businesses and performers</h2>
                {w.directory.map((o) => (
                  <article key={o.id}>
                    <b>{o.display_name}</b>
                    <p>{o.bio}</p>
                    {o.services.map((s) => (
                      <p key={s.id}>
                        {s.name} · {s.details}{" "}
                        {w.actor?.id === o.id && (
                          <button
                            onClick={() =>
                              command("manage_community", "remove_service", {
                                org: o.id,
                                id: s.id,
                              })
                            }
                          >
                            Remove {s.name}
                          </button>
                        )}
                      </p>
                    ))}
                  </article>
                ))}
              </section>
              <section>
                <h2>Neighbors in shared communities</h2>
                {w.neighbors.map((n) => (
                  <article key={n.id}>
                    {n.photo && (
                      <img alt="" width={40} height={40} src={n.photo} />
                    )}
                    <b>{n.name}</b>
                    <p>{n.bio}</p>
                  </article>
                ))}
              </section>
              <section>
                <h2>Sign-in and devices</h2>
                <button
                  className="secondary"
                  onClick={() =>
                    task(async () => {
                      const { error } = await auth().signOut({
                        scope: "others",
                      });
                      if (error) throw error;
                    }, "Other devices signed out.")
                  }
                >
                  Sign out other devices
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    task(async () => {
                      const { error } = await auth().signOut({
                        scope: "local",
                      });
                      if (error) throw error;
                      sessionStorage.removeItem("block.actor");
                      set(null);
                      Code("");
                    })
                  }
                >
                  Sign out this device
                </button>
              </section>
            </>
          )
        )}
      </fieldset>
    </main>
  );
}
