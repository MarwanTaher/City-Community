"use client";
import { pilot, bulletinFetch } from "../features/account/client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  House,
  MapPin,
  Plus,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  LayoutGrid,
  Building2,
  Mail,
  CalendarDays,
  HandHeart,
  Wrench,
  Music2,
  Megaphone,
  Users,
  MessageCircle,
  SlidersHorizontal,
  X,
  Check,
  Leaf,
  BookOpen,
  Menu,
  Flag,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { Row, Snapshot } from "../lib/database";
type View = "Bulletin" | "Communities" | "Inbox" | "Profile";
type Panel = {
  type: "post" | "profile" | "compose" | "switch" | "proposal" | "cases";
  id?: number;
};
const icons: Record<string, typeof Wrench> = {
  "Tool loan": HandHeart,
  "Paid work": Wrench,
  Event: Music2,
  Announcement: Megaphone,
};
const colors: Record<string, string> = {
  "Tool loan": "mint",
  "Paid work": "lilac",
  Event: "gold",
  Announcement: "peach",
};
const words = (v: unknown) => String(v ?? "");
const money = (n: unknown) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "PLN" }).format(
    Number(n) / 100,
  );
const date = (v: unknown) =>
  new Date(String(v)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
const age = (v: unknown) => {
  const h = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(String(v))) / 3600000),
  );
  return h < 1
    ? "Just now"
    : h < 24
      ? h + "h ago"
      : Math.floor(h / 24) + "d ago";
};
function Avatar({ p }: { p: Row }) {
  return <span className={"avatar " + p.color}>{p.initials}</span>;
}
function Tag({ kind }: { kind: string }) {
  const Icon = icons[kind] || Leaf;
  return (
    <span className={"tag " + colors[kind]}>
      <Icon size={13} />
      {kind}
    </span>
  );
}
function Form({
  children,
  on,
  label,
}: {
  children: ReactNode;
  on: (fields: Record<string, string>) => void;
  label: string;
}) {
  return (
    <form
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        on(
          Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >,
        );
      }}
    >
      {children}
      <button className="primary">
        {label}
        <ArrowRight size={15} />
      </button>
    </form>
  );
}
function Field({
  label,
  name,
  area = false,
  type = "text",
  value = "",
  required = true,
}: {
  label: string;
  name: string;
  area?: boolean;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      {area ? (
        <textarea
          name={name}
          defaultValue={value}
          required={required}
          maxLength={1200}
        />
      ) : (
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={value}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "0.01" : undefined}
        />
      )}
    </label>
  );
}
function Dialog({
  children,
  title,
  close,
}: {
  children: ReactNode;
  title: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    const focus = document.activeElement as HTMLElement;
    el?.showModal();
    return () => {
      el?.close();
      focus?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogBody">
        <div className="dialogTop">
          <small>ON OUR BLOCK</small>
          <button aria-label="Close dialog" className="iconbtn" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export default function Page() {
  const [s, setS] = useState<Snapshot | null>(null),
    [view, V] = useState<View>("Bulletin"),
    [panel, P] = useState<Panel | null>(null),
    [scope, G] = useState(0),
    [filter, F] = useState("All posts"),
    [kind, K] = useState("Tool loan"),
    [extra, E] = useState(""),
    [msg, M] = useState(""),
    [error, Err] = useState(""),
    [busy, B] = useState(false),
    [mobile, N] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    bulletinFetch({ cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        setS(data);
      })
      .catch((e) => Err(e.message));
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => M(""), 2800);
    return () => clearTimeout(id);
  }, [msg]);
  function show(p: Panel | null) {
    P(p);
    E("");
    Err("");
    N(false);
  }
  function nav(v: View) {
    V(v);
    show(null);
    N(false);
  }
  async function act(
    payload: Record<string, unknown>,
    success = "Saved",
    close = false,
  ) {
    if (pending.current) return;
    pending.current = true;
    B(true);
    Err("");
    try {
      const r = await bulletinFetch({
        method: "POST",
        headers: { "Content-Type": "application/json", "x-demo-action": "1" },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setS(d);
      M(success);
      E("");
      if (close) show(null);
    } catch (e) {
      Err((e as Error).message);
    } finally {
      pending.current = false;
      B(false);
    }
  }
  if (!s)
    return (
      <main className="loading">
        <House />
        <h1>On Our Block</h1>
        <p>{error || "Opening the neighborhood bulletin…"}</p>
        {error && <button onClick={() => location.reload()}>Try again</button>}
      </main>
    );
  const data = s,
    person = (id: unknown) => data.people.find((p) => p.id === Number(id))!,
    me = person(s.person);
  const feature = s.posts.find((p) => p.id === 1);
  const selected = s.posts.find((p) => p.id === panel?.id),
    openPost = (id: unknown) => show({ type: "post", id: Number(id) });
  function pickGroup(id: number) {
    G(id);
    F("All posts");
    nav("Bulletin");
  }
  function postCard(p: Row) {
    const a = person(p.author);
    return (
      <article className="postCard" key={p.id}>
        <div className="line">
          <Tag kind={String(p.kind)} />
          <span className="when">{age(p.created)}</span>
        </div>
        <button className="postTitle" onClick={() => openPost(p.id)}>
          {p.title}
        </button>
        <p>{p.body}</p>
        <div className="postFoot">
          <button
            className="identity"
            onClick={() => show({ type: "profile", id: Number(p.author) })}
          >
            <Avatar p={a} />
            {a.name}
          </button>
          <span className="place">{p.community}</span>
          <button
            aria-label={"Open discussion for " + p.title}
            className="reply"
            onClick={() => openPost(p.id)}
          >
            <MessageCircle size={15} />
            {p.replies}
          </button>
        </div>
        {p.status !== "Open" && <small>{p.status}</small>}
      </article>
    );
  }
  function profile(id: number) {
    const p = person(id);
    const items = data.feedback.filter((f) => f.recipient === id);
    const connection = data.contacts.find(
      (c) => c.sender === id || c.recipient === id,
    );
    return (
      <>
        <div className="profileHead">
          <Avatar p={p} />
          <h2>{p.name}</h2>
          <p>{p.bio}</p>
          {id !== data.person && (
            <button
              className="secondary"
              onClick={() =>
                connection
                  ? nav("Inbox")
                  : act({ action: "contact", to: id }, "Message request sent")
              }
            >
              {connection ? "View in inbox" : "Request to message"}
            </button>
          )}
        </div>
        {["Neighbor thank-yous", "Paid work reviews"].map((h, j) => (
          <section key={h}>
            <h3>{h}</h3>
            {items
              .filter((f) => Boolean(f.stars) === Boolean(j))
              .map((f) => (
                <div className="paper" key={f.id}>
                  {j ? (
                    <b>
                      {"★".repeat(Number(f.stars))} · {f.service}
                    </b>
                  ) : (
                    <HandHeart size={20} />
                  )}
                  <p>“{f.body}”</p>
                  <small>
                    {person(f.author).name} ·{" "}
                    {j
                      ? "Completed booking"
                      : f.approved
                        ? "Tool loan"
                        : "Awaiting approval"}
                  </small>
                  {!f.approved && id === data.person ? (
                    <button
                      onClick={() =>
                        act({ action: "approveThanks", post: f.post })
                      }
                    >
                      Publish to original audience
                    </button>
                  ) : null}
                </div>
              ))}
            {!items.some((f) => Boolean(f.stars) === Boolean(j)) && (
              <p className="empty">
                No {j ? "service reviews" : "thank-yous"} here yet.
              </p>
            )}
          </section>
        ))}
      </>
    );
  }
  function detail(p: Row) {
    const id = Number(p.id),
      mine = p.author === data.person,
      doIt = (
        action: string,
        fields: Record<string, unknown> = {},
        label = "Saved",
      ) => act({ action, post: id, ...fields }, label);
    const a = data.agreements.find((x) => x.post === id),
      myHelper = a?.helper === data.person,
      offers = data.offers.filter((o) => o.post === id),
      review = data.feedback.find((f) => f.post === id);
    return (
      <>
        <Tag kind={String(p.kind)} />
        <h2>{p.title}</h2>
        <button
          className="identity"
          onClick={() => show({ type: "profile", id: Number(p.author) })}
        >
          <Avatar p={person(p.author)} />
          {p.name}
        </button>
        <p>{p.body}</p>
        <div className="audience">
          <MapPin size={15} />
          {p.community} · {p.status}
        </div>
        {p.kind === "Event" && (
          <div className="paper">
            <h3>Make it happen</h3>
            <p>
              <CalendarDays size={15} />{" "}
              {new Date(String(p.starts_at)).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            <p>
              {p.venue ? "✓ Venue committed" : "Venue needed"} ·{" "}
              {p.performer ? "✓ Performer committed" : "Performer needed"}
            </p>
            <progress value={Number(p.seats)} max={Number(p.capacity)} />
            <p>
              {p.seats} of {p.capacity} seats pledged · {p.threshold} needed to
              confirm · Pledge by {date(p.deadline)}
            </p>
            {p.status !== "Canceled" && (
              <div className="actions">
                <button
                  className="primary"
                  onClick={() =>
                    doIt(
                      p.pledged ? "withdraw" : "pledge",
                      {},
                      p.pledged ? "Pledge withdrawn" : "Your seat is pledged",
                    )
                  }
                >
                  {p.pledged ? "Withdraw pledge" : "Pledge a seat"}
                </button>
                {!p.venue && data.person === 4 ? (
                  <button onClick={() => doIt("venue")}>Offer to host</button>
                ) : null}
                {!p.performer && data.person === 5 ? (
                  <button onClick={() => doIt("perform")}>
                    Offer to perform
                  </button>
                ) : null}
                {(mine ||
                  p.venue === data.person ||
                  p.performer === data.person) && (
                  <button onClick={() => E("cancel")}>Cancel event</button>
                )}
                {mine && (
                  <button onClick={() => E("reschedule")}>Reschedule</button>
                )}
                {extra === "reschedule" && (
                  <Form
                    label="Request fresh commitments"
                    on={(f) =>
                      doIt("reschedule", {
                        starts: new Date(f.starts).toISOString(),
                        deadline: new Date(f.deadline).toISOString(),
                      })
                    }
                  >
                    <p>
                      Current attendees, the venue and the performer will be
                      asked to confirm again.
                    </p>
                    <Field
                      name="starts"
                      label="New event time"
                      type="datetime-local"
                    />
                    <Field
                      name="deadline"
                      label="New pledge deadline"
                      type="datetime-local"
                    />
                  </Form>
                )}
                {extra === "cancel" && (
                  <button onClick={() => doIt("cancelEvent")}>
                    Confirm cancellation
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {["Paid work", "Tool loan"].includes(String(p.kind)) && (
          <section>
            {!mine && p.status === "Open" && (
              <Form
                label={p.kind === "Paid work" ? "Send quote" : "Offer a loan"}
                on={(f) =>
                  doIt(
                    "offer",
                    {
                      terms: f.terms,
                      price: Math.round(Number(f.price || 0) * 100),
                    },
                    "Offer sent",
                  )
                }
              >
                <Field
                  name="terms"
                  label="Terms and availability"
                  value={words(offers[0]?.terms)}
                />
                {p.kind === "Paid work" && (
                  <Field
                    name="price"
                    type="number"
                    label="Quoted price (PLN)"
                  />
                )}
              </Form>
            )}
            {offers.map((o) => (
              <div className="paper" key={o.id}>
                <b>{person(o.person).name}</b>
                <p>
                  {o.terms}
                  {p.kind === "Paid work" ? " · " + money(o.price) : ""}
                </p>
                {mine && p.status === "Open" ? (
                  <button
                    onClick={() =>
                      doIt("accept", { offer: o.id }, "Offer accepted")
                    }
                  >
                    Accept offer
                  </button>
                ) : (
                  <small>{o.status}</small>
                )}
              </div>
            ))}
          </section>
        )}
        {a && (
          <section className="agreement">
            <h3>Private agreement</h3>
            <small>
              {a.status} · {person(a.helper).name}
            </small>
            <p>
              {a.terms} {p.kind === "Paid work" && money(a.price)}
            </p>
            {a.pickup && <p>Handoff · {a.pickup}</p>}
            {a.status === "Accepted" && myHelper && (
              <Form label="Start agreement" on={(f) => doIt("handoff", f)}>
                <Field name="body" label="Private handoff or start details" />
              </Form>
            )}
            {a.status === "In progress" &&
              ((p.kind === "Paid work" && myHelper) ||
                (p.kind === "Tool loan" && mine)) && (
                <button onClick={() => doIt("finish")}>
                  {mine ? "Mark returned" : "Propose completion"}
                </button>
              )}
            {a.status === "Awaiting confirmation" &&
              ((p.kind === "Paid work" && mine) ||
                (p.kind === "Tool loan" && myHelper)) && (
                <button onClick={() => doIt("complete")}>
                  Confirm completion
                </button>
              )}
            {a.status !== "Completed" &&
              (a.proposal ? (
                <div className="paper">
                  <b>Proposed change</b>
                  <p>
                    {a.proposal} · {money(a.proposed_price)}
                  </p>
                  {a.proposed_by !== data.person && (
                    <>
                      <button onClick={() => doIt("approveChange")}>
                        Approve change
                      </button>{" "}
                      <button onClick={() => doIt("declineChange")}>
                        Decline
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <details>
                  <summary>Propose a change</summary>
                  <Form
                    label="Send change"
                    on={(f) =>
                      doIt("change", {
                        terms: f.terms,
                        price: Math.round(Number(f.price || 0) * 100),
                      })
                    }
                  >
                    <Field label="Revised terms" name="terms" />
                    {p.kind === "Paid work" && (
                      <Field
                        label="Revised total (PLN)"
                        type="number"
                        name="price"
                      />
                    )}
                  </Form>
                </details>
              ))}
            <details>
              <summary>
                Private messages (
                {data.messages.filter((m) => m.agreement === a.id).length})
              </summary>
              {data.messages
                .filter((m) => m.agreement === a.id)
                .map((m) => (
                  <p key={m.id}>
                    <b>{person(m.author).name}</b> · {m.body}
                  </p>
                ))}
              <Form label="Send privately" on={(f) => doIt("message", f)}>
                <Field name="body" label="Message" />
              </Form>
            </details>
            {a.status === "Completed" && mine && !review && (
              <Form
                label={
                  p.kind === "Paid work"
                    ? "Publish review"
                    : "Send thank-you for approval"
                }
                on={(f) => doIt("feedback", f)}
              >
                <Field
                  name="body"
                  label={
                    p.kind === "Paid work"
                      ? "Review this work"
                      : "Thank-you note"
                  }
                />
                {p.kind === "Paid work" && (
                  <label>
                    Service rating
                    <select name="stars">
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                )}
              </Form>
            )}
          </section>
        )}
        <section>
          <h3>Discussion</h3>
          {data.notes
            .filter((n) => n.post === id)
            .map((n) => (
              <p key={n.id}>
                <b>{person(n.author).name}</b> · {n.body}
              </p>
            ))}
          <Form label="Reply" on={(f) => doIt("reply", f, "Reply posted")}>
            <Field label={"Reply to " + p.community} name="body" />
          </Form>
        </section>
        <details>
          <summary>Post options</summary>
          {mine && !p.root && p.space !== 1 && p.kind !== "Event" ? (
            <Form
              label="Share with wider community"
              on={(f) => doIt("widen", f)}
            >
              <Field
                name="title"
                label="Preview title"
                value={words(p.title)}
              />
              <Field
                name="body"
                label="New audience sees only this text"
                value={words(p.body)}
                area
              />
            </Form>
          ) : null}
          <Form
            label="Report privately"
            on={(f) => doIt("report", f, "Report sent to the demo steward")}
          >
            <Field name="body" label="What happened?" />
          </Form>
          {!mine && (
            <button
              onClick={() =>
                act({ action: "block", post: id }, "Resident blocked", true)
              }
            >
              Block this author
            </button>
          )}
        </details>
      </>
    );
  }
  const groupName = s.groups.find((g) => g.id === scope)?.name;
  const cards = s.posts.filter(
    (p) =>
      (!scope || p.space === scope) &&
      (filter === "All posts" || p.kind === filter) &&
      (!feature ||
        p.id !== feature.id ||
        scope !== 0 ||
        filter !== "All posts"),
  );
  return (
    <>
      <header className="top">
        <div className="headInner">
          <button className="brand" onClick={() => pickGroup(0)}>
            <span className="brandMark">
              <House size={24} />
            </span>
            On Our Block<span className="brandDot">.</span>
          </button>
          <button className="location" onClick={() => nav("Communities")}>
            <MapPin size={16} />
            Oakwood <ChevronDown size={14} />
          </button>
          <div className="headEnd">
            <button
              className="identity"
              onClick={() =>
                pilot ? location.assign("/account") : show({ type: "switch" })
              }
            >
              <Avatar p={me} />
              <span>{me.name}</span>
              <ChevronDown size={14} />
            </button>
            <button
              aria-label="Navigation"
              className="mobileMenu"
              onClick={() => N(!mobile)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <div className="shell">
        <aside className={mobile ? "side opened" : "side"}>
          <nav>
            {(
              [
                ["Bulletin", LayoutGrid],
                ["Communities", Building2],
                ["Inbox", Mail],
                ["Profile", Users],
              ] as const
            ).map(([v, I]) => (
              <button
                key={v}
                className={view === v ? "active" : ""}
                onClick={() => nav(v)}
              >
                <I size={18} />
                {v === "Bulletin"
                  ? "Community feed"
                  : v === "Profile"
                    ? "My profile"
                    : v}
                {v === "Inbox" && s.notices.length > 0 && (
                  <em>{s.notices.length}</em>
                )}
              </button>
            ))}
          </nav>
          <div className="sideGroups">
            <small>MY COMMUNITIES</small>
            {s.groups.map((g) => (
              <button key={g.id} onClick={() => pickGroup(Number(g.id))}>
                <i className={"dot d" + g.id} />
                {g.name}
              </button>
            ))}
          </div>
          <div className="demo">
            <small>{pilot ? "ACCOUNT" : "LOCAL DEMO"}</small>
            <button
              onClick={() =>
                pilot ? location.assign("/account") : show({ type: "switch" })
              }
            >
              {pilot ? "Account & identities" : "Switch resident"}{" "}
              <ArrowRight size={14} />
            </button>
          </div>
        </aside>
        <main>
          <div className="intro">
            <div>
              <div className="over">
                <i className="dot" /> OAKWOOD NEIGHBORHOOD
              </div>
              <h1>
                {view === "Bulletin"
                  ? "The bulletin"
                  : view === "Profile"
                    ? "My profile"
                    : view}
              </h1>
            </div>
            {view === "Bulletin" && (
              <button
                className="primary"
                onClick={() => {
                  K("Tool loan");
                  show({ type: "compose" });
                }}
              >
                <Plus size={18} />
                Create post
              </button>
            )}
          </div>
          {view === "Bulletin" && (
            <>
              {feature && !scope && filter === "All posts" && (
                <article className="feature">
                  <div className="featureCopy">
                    <div className="over">
                      <Music2 size={15} /> FEATURED EVENT
                    </div>
                    <h2>{feature.title}</h2>
                    <p>
                      Live piano, good company, and a table at Demo Corner Café.
                    </p>
                    <span className="eventDate">
                      <CalendarDays size={15} />
                      {date(feature.starts_at)} <i /> Demo Corner Café
                    </span>
                    <button onClick={() => openPost(feature.id)}>
                      View event <ArrowUpRight size={16} />
                    </button>
                  </div>
                  <img
                    src="/juniper.webp"
                    alt="Illustration of Demo Corner Café with a striped awning and a bicycle outside"
                  />
                </article>
              )}
              <div className="sectionHead">
                <h2>{groupName || "Community feed"}</h2>
                <label className="scope">
                  <SlidersHorizontal size={15} />
                  <select
                    aria-label="Feed audience"
                    value={scope}
                    onChange={(e) => G(Number(e.target.value))}
                  >
                    <option value={0}>All communities</option>
                    {s.groups.map((g) => (
                      <option key={g.id} value={Number(g.id)}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="filters">
                {[
                  "All posts",
                  "Tool loan",
                  "Paid work",
                  "Event",
                  "Announcement",
                ].map((f) => (
                  <button
                    key={f}
                    aria-pressed={f === filter}
                    className={f === filter ? "on" : ""}
                    onClick={() => F(f)}
                  >
                    {(
                      {
                        "Tool loan": "Tool loans",
                        Event: "Events",
                        Announcement: "Notices",
                      } as Record<string, string>
                    )[f] || f}
                  </button>
                ))}
              </div>
              <div className="cards">{cards.map(postCard)}</div>
              {!cards.length && (
                <p className="empty">
                  No posts in this view yet. Start the conversation with Create
                  post.
                </p>
              )}
            </>
          )}
          {view === "Communities" && (
            <>
              <p className="lead">Choose who you share with.</p>
              <div className="cards">
                {s.groups.map((g) => (
                  <button
                    className="groupCard"
                    key={g.id}
                    onClick={() => pickGroup(Number(g.id))}
                  >
                    <Building2 />
                    <small>{g.level}</small>
                    <h3>{g.name}</h3>
                    <span>Open feed →</span>
                  </button>
                ))}
              </div>
              <button
                className="secondary"
                onClick={() =>
                  pilot
                    ? location.assign("/account")
                    : show({ type: "proposal" })
                }
              >
                <Plus size={16} />
                Join or propose a community
              </button>
              {s.proposals.map((p) => (
                <div className="paper" key={p.id}>
                  {p.name} · {p.status}{" "}
                  {s.person === 6 && p.status === "Pending" && (
                    <button
                      onClick={() => act({ action: "approveGroup", id: p.id })}
                    >
                      Approve
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
          {view === "Profile" && profile(s.person)}
          {view === "Inbox" && (
            <>
              <h3>Conversations</h3>
              {s.contacts.length === 0 && (
                <p className="empty">
                  Visit a neighbor’s profile to request a conversation.
                </p>
              )}
              {s.contacts.map((c) => (
                <div className="paper" key={c.id}>
                  <b>
                    {
                      person(c.sender === s.person ? c.recipient : c.sender)
                        .name
                    }
                  </b>
                  <p>{c.state}</p>
                  {c.state === "Pending" && c.recipient === s.person && (
                    <div className="actions">
                      <button
                        className="primary"
                        onClick={() =>
                          act({ action: "allowContact", id: c.id })
                        }
                      >
                        Accept request
                      </button>
                      <button
                        onClick={() =>
                          act({ action: "declineContact", id: c.id })
                        }
                      >
                        Decline
                      </button>
                    </div>
                  )}
                  {c.state === "Accepted" && (
                    <>
                      <div>
                        {s.direct
                          .filter((d) => d.thread === c.id)
                          .map((d) => (
                            <p key={d.id}>
                              <b>{person(d.author).name}</b> · {d.body}
                            </p>
                          ))}
                      </div>
                      <Form
                        label="Send privately"
                        on={(f) =>
                          act(
                            { action: "direct", id: c.id, ...f },
                            "Message sent",
                          )
                        }
                      >
                        <Field name="body" label="Private message" />
                      </Form>
                    </>
                  )}
                  {c.state !== "Blocked" && (
                    <button
                      className="secondary"
                      onClick={() =>
                        act(
                          { action: "blockContact", id: c.id },
                          "Contact blocked",
                        )
                      }
                    >
                      Block contact
                    </button>
                  )}
                </div>
              ))}
              <h3>Updates</h3>
              {s.notices.map((n) => (
                <button
                  className="listItem"
                  key={n.id}
                  onClick={() => openPost(n.post)}
                >
                  <Mail />
                  {n.label} · {s.posts.find((p) => p.id === n.post)?.title}
                  <ArrowRight />
                </button>
              ))}
              {!s.notices.length && (
                <p className="empty">
                  You’re all caught up. Replies and offers will appear here.
                </p>
              )}
              <h3>My agreements</h3>
              {s.agreements
                .filter((a) => s.posts.some((p) => p.id === a.post))
                .map((a) => (
                  <button
                    key={a.id}
                    className="listItem"
                    onClick={() => openPost(a.post)}
                  >
                    <BookOpen />
                    {s.posts.find((p) => p.id === a.post)?.title} · {a.status}
                    <ArrowRight />
                  </button>
                ))}
              <button
                className="secondary"
                onClick={() => show({ type: "cases" })}
              >
                <Flag size={16} />{" "}
                {s.person === 6 ? "Moderation queue" : "My reports"}
              </button>
            </>
          )}
        </main>
      </div>
      {panel && (
        <Dialog title={panel.type} close={() => show(null)}>
          {panel.type === "post" && selected && detail(selected)}
          {panel.type === "profile" && profile(panel.id!)}
          {panel.type === "switch" && (
            <>
              <h2>Switch resident</h2>
              <p>Explore Oakwood with a fictional demo identity.</p>
              {s.people.map((p) => (
                <button
                  className="switchRow"
                  key={p.id}
                  onClick={async () => {
                    await act(
                      { action: "switch", person: p.id },
                      "Demo resident switched",
                      true,
                    );
                    G(0);
                    F("All posts");
                  }}
                >
                  <Avatar p={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>{p.bio}</small>
                  </span>
                  {p.id === s.person && <Check size={18} />}
                </button>
              ))}
            </>
          )}
          {panel.type === "compose" && (
            <>
              <h2>Create a post</h2>
              <Form
                label="Publish post"
                on={(f) =>
                  act(
                    {
                      action: "post",
                      ...f,
                      kind,
                      ...(kind === "Event"
                        ? {
                            starts: new Date(f.starts).toISOString(),
                            deadline: new Date(f.deadline).toISOString(),
                          }
                        : {}),
                    },
                    "Post published",
                    true,
                  )
                }
              >
                <label>
                  Post type
                  <select value={kind} onChange={(e) => K(e.target.value)}>
                    {Object.keys(icons).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Visible to
                  <select name="space" defaultValue={scope || s.groups[0].id!}>
                    {s.groups.map((g) => (
                      <option key={g.id} value={Number(g.id)}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field name="title" label="Title" />
                <Field name="body" label="Details" area />
                {kind === "Event" && (
                  <>
                    <Field
                      name="starts"
                      type="datetime-local"
                      label="Event time"
                    />
                    <Field
                      name="capacity"
                      type="number"
                      label="Available seats"
                    />
                    <Field
                      name="threshold"
                      type="number"
                      label="Pledges needed"
                    />
                    <Field
                      name="deadline"
                      type="datetime-local"
                      label="Pledge deadline"
                    />
                  </>
                )}
              </Form>
            </>
          )}
          {panel.type === "proposal" && (
            <>
              <h2>Community access</h2>
              <Form
                label="Redeem invitation"
                on={(f) =>
                  act({ action: "redeem", ...f }, "Joined community", true)
                }
              >
                <Field name="code" label="One-time invitation code" />
              </Form>
              {s.person === 6 && (
                <>
                  <Form
                    label="Generate invitation"
                    on={(f) => act({ action: "invite", ...f }, "Code created")}
                  >
                    <label>
                      Community
                      <select name="space">
                        {[
                          1,
                          2,
                          3,
                          4,
                          ...s.groups
                            .map((g) => Number(g.id))
                            .filter((i) => i > 4),
                        ].map((id) => (
                          <option key={id} value={id}>
                            {[
                              "",
                              "Oakwood",
                              "Maple Street",
                              "Maple House",
                              "Cedar House",
                            ][id] || s.groups.find((g) => g.id === id)?.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </Form>
                  {s.invites.map((inv) => (
                    <p key={inv.code}>
                      Group {inv.space} · <code>{inv.code}</code>
                    </p>
                  ))}
                </>
              )}
              <h3>Propose a community</h3>
              <Form
                label="Submit proposal"
                on={(f) =>
                  act({ action: "propose", ...f }, "Proposal sent", true)
                }
              >
                <Field name="title" label="Community name" />
                <label>
                  Parent community
                  <select name="space">
                    {s.groups
                      .filter((g) => g.level !== "Building")
                      .map((g) => (
                        <option key={g.id} value={Number(g.id)}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </label>
              </Form>
            </>
          )}
          {panel.type === "cases" && (
            <>
              <h2>{s.person === 6 ? "Moderation queue" : "My reports"}</h2>
              {s.reports.length ? (
                s.reports.map((r) => (
                  <div className="paper" key={r.id}>
                    <b>
                      Report #{r.id} · {r.status}
                    </b>
                    <p>{r.reason}</p>
                    {s.person === 6 && r.status === "Open" && (
                      <button
                        onClick={() => act({ action: "resolve", id: r.id })}
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p>No open reports.</p>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {busy && <small role="status">Saving…</small>}
          {msg && (
            <small role="status" className="saved">
              <Check size={14} />
              {msg}
            </small>
          )}
        </Dialog>
      )}
      {!panel && (msg || error) && (
        <div role="status" className="toast">
          {error || msg}
        </div>
      )}
    </>
  );
}
