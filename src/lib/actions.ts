import { randomUUID } from "node:crypto";
import {
  type DB,
  one,
  run,
  rows,
  visible,
  requireThat as check,
} from "./database.ts";
export type Input = Record<string, unknown>;
function text(v: unknown, max = 1200) {
  check(
    typeof v === "string" && v.trim().length && v.trim().length <= max,
    "Please enter a valid value.",
  );
  return v.trim();
}
function integer(v: unknown, min: number, max: number) {
  const n = Number(v);
  check(
    Number.isSafeInteger(n) && n >= min && n <= max,
    "Number is outside the allowed range.",
  );
  return n;
}
export function mutate(db: DB, me: number, input: Input) {
  db.exec("BEGIN IMMEDIATE");
  try {
    apply(db, me, input);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function apply(db: DB, me: number, i: Input) {
  const action = i.action;
  const member = (space: number) =>
    check(
      one(db, "SELECT 1 FROM membership WHERE person=? AND space=?", me, space),
      "Community access required.",
    );
  const notice = (to: number, id: number, label: string) =>
    run(
      db,
      "INSERT INTO notices(person,post,label) VALUES(?,?,?)",
      to,
      id,
      label,
    );
  if (action === "invite") {
    check(me === 6, "Steward access required.");
    const space = integer(i.space, 1, 1e8);
    check(
      one(db, "SELECT id FROM groups_ WHERE id=?", space),
      "Unknown community",
    );
    const code = randomUUID();
    run(
      db,
      "INSERT INTO invites VALUES(?,?,?,NULL)",
      code,
      space,
      new Date(Date.now() + 86400000).toISOString(),
    );
    return;
  }
  if (action === "redeem") {
    const code = text(i.code, 60);
    const invite = one(
      db,
      "SELECT * FROM invites WHERE code=? AND used IS NULL AND expires>?",
      code,
      new Date().toISOString(),
    );
    check(invite, "Invitation expired or already used.");
    check(
      !one(
        db,
        "SELECT person FROM membership WHERE space=? AND person=?",
        invite.space,
        me,
      ),
      "Already a member.",
    );
    run(db, "INSERT INTO membership VALUES(?,?)", me, invite.space);
    run(db, "UPDATE invites SET used=? WHERE code=?", me, code);
    return;
  }
  if (action === "contact") {
    const to = integer(i.to, 1, 2147483647);
    check(
      to !== me && one(db, "SELECT id FROM people WHERE id=?", to),
      "Choose a neighbor.",
    );
    check(
      !one(
        db,
        "SELECT 1 FROM blocks WHERE (person=? AND other=?) OR (person=? AND other=?)",
        me,
        to,
        to,
        me,
      ),
      "Contact blocked.",
    );
    check(
      !one(
        db,
        "SELECT id FROM contacts WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)",
        me,
        to,
        to,
        me,
      ),
      "A conversation or request already exists.",
    );
    run(db, "INSERT INTO contacts(sender,recipient) VALUES(?,?)", me, to);
    return;
  }
  if (
    ["allowContact", "declineContact", "direct", "blockContact"].includes(
      String(action),
    )
  ) {
    const thread = one(
      db,
      "SELECT * FROM contacts WHERE id=? AND (sender=? OR recipient=?)",
      Number(i.id),
      me,
      me,
    );
    check(thread, "Conversation unavailable.");
    const other = Number(
      thread.sender === me ? thread.recipient : thread.sender,
    );
    if (action === "blockContact") {
      run(db, "INSERT OR IGNORE INTO blocks VALUES(?,?)", me, other);
      run(db, "UPDATE contacts SET state='Blocked' WHERE id=?", thread.id);
      return;
    }
    check(
      !one(
        db,
        "SELECT 1 FROM blocks WHERE (person=? AND other=?) OR (person=? AND other=?)",
        me,
        other,
        other,
        me,
      ),
      "Contact blocked.",
    );
    if (action === "direct") {
      check(thread.state === "Accepted", "Accept the request first.");
      run(
        db,
        "INSERT INTO direct_messages(thread,author,body) VALUES(?,?,?)",
        thread.id,
        me,
        text(i.body),
      );
    } else {
      check(
        thread.recipient === me && thread.state === "Pending",
        "Only the recipient can respond.",
      );
      run(
        db,
        "UPDATE contacts SET state=? WHERE id=?",
        action === "allowContact" ? "Accepted" : "Declined",
        thread.id,
      );
    }
    return;
  }
  if (action === "propose") {
    const parent = integer(i.space, 1, 1e8);
    member(parent);
    run(
      db,
      "INSERT INTO proposals(author,parent,name) VALUES(?,?,?)",
      me,
      parent,
      text(i.title, 60),
    );
    return;
  }
  if (action === "approveGroup") {
    check(me === 6, "Steward access required.");
    const id = Number(i.id),
      p = one(
        db,
        "SELECT * FROM proposals WHERE id=? AND status='Pending'",
        id,
      );
    check(p, "Proposal unavailable.");
    const parent = one(db, "SELECT level FROM groups_ WHERE id=?", p.parent);
    check(
      parent.level !== "Building",
      "Choose a street or neighborhood as parent.",
    );
    const g = run(
      db,
      "INSERT INTO groups_(name,level,parent) VALUES(?,?,?)",
      p.name,
      parent.level === "Street" ? "Building" : "Street",
      p.parent,
    );
    for (const person of new Set([me, Number(p.author)]))
      run(db, "INSERT INTO membership VALUES(?,?)", person, g.lastInsertRowid);
    run(db, "UPDATE proposals SET status='Approved' WHERE id=?", id);
    return;
  }
  if (action === "resolve") {
    check(me === 6, "Steward access required.");
    run(
      db,
      "UPDATE reports SET status='Resolved' WHERE id=? AND author!=? AND post IN (SELECT id FROM posts WHERE author!=6)",
      Number(i.id),
      me,
    );
    return;
  }
  if (action === "post") {
    const space = Number(i.space);
    member(space);
    const kind = text(i.kind, 30);
    check(
      ["Tool loan", "Paid work", "Event", "Announcement"].includes(kind),
      "Unknown post type.",
    );
    const starts =
      kind === "Event" ? new Date(text(i.starts, 40)).toISOString() : null;
    const cap = kind === "Event" ? integer(i.capacity, 1, 200) : 0;
    const threshold = kind === "Event" ? integer(i.threshold, 1, cap) : 0;
    const deadline =
      kind === "Event" ? new Date(text(i.deadline, 40)).toISOString() : null;
    check(
      !deadline ||
        (Date.parse(deadline) > Date.now() && starts && starts >= deadline),
      "Choose a future pledge deadline before the event.",
    );
    run(
      db,
      "INSERT INTO posts(author,space,kind,title,body,created,capacity,threshold,deadline,starts_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      me,
      space,
      kind,
      text(i.title, 100),
      text(i.body),
      new Date().toISOString(),
      cap,
      threshold,
      deadline,
      starts,
    );
    return;
  }
  const id = integer(i.post, 1, 1e9),
    p = visible(db, me).find((p) => p.id === id);
  check(p, "This post is unavailable.");
  const owner = Number(p.author),
    master = Number(p.root || id);
  const agreement = one(db, "SELECT * FROM agreements WHERE post=?", master);
  if (action === "report") {
    run(
      db,
      "INSERT INTO reports(author,post,reason) VALUES(?,?,?)",
      me,
      id,
      text(i.body),
    );
    return;
  }
  if (action === "block") {
    check(owner !== me, "Choose another resident.");
    run(db, "INSERT OR IGNORE INTO blocks VALUES(?,?)", me, owner);
    return;
  }
  if (action === "reply") {
    run(
      db,
      "INSERT INTO notes(post,author,body) VALUES(?,?,?)",
      id,
      me,
      text(i.body),
    );
    if (me !== owner) notice(owner, id, "New reply");
    return;
  }
  if (action === "widen") {
    check(
      me === owner && !p.root && p.kind !== "Event",
      "Only the original author can share this request.",
    );
    const group = one(db, "SELECT parent FROM groups_ WHERE id=?", p.space);
    check(group.parent, "Already at widest audience.");
    member(Number(group.parent));
    check(
      !one(
        db,
        "SELECT id FROM posts WHERE root=? AND space=?",
        id,
        group.parent,
      ),
      "Already shared there.",
    );
    run(
      db,
      "INSERT INTO posts(author,space,kind,title,body,created,root,status) VALUES(?,?,?,?,?,?,?,?)",
      me,
      group.parent,
      p.kind,
      text(i.title, 100),
      text(i.body),
      new Date().toISOString(),
      id,
      p.status,
    );
    return;
  }
  if (action === "reschedule") {
    check(
      me === owner && p.kind === "Event" && p.status !== "Canceled",
      "Only the organizer can reschedule.",
    );
    const starts = new Date(text(i.starts, 40)).toISOString(),
      deadline = new Date(text(i.deadline, 40)).toISOString();
    check(
      Date.parse(deadline) > Date.now() && starts >= deadline,
      "Choose a future deadline before the event.",
    );
    check(
      starts !== p.starts_at || deadline !== p.deadline,
      "Choose a new time.",
    );
    const recipients = new Set(
      rows(db, "SELECT person FROM pledges WHERE post=?", id).map((r) =>
        Number(r.person),
      ),
    );
    if (p.venue) recipients.add(Number(p.venue));
    if (p.performer) recipients.add(Number(p.performer));
    run(
      db,
      "INSERT INTO event_history(post,starts_at,deadline,previous_seats,revised_at) VALUES(?,?,?,?,?)",
      id,
      p.starts_at,
      p.deadline,
      p.seats,
      new Date().toISOString(),
    );
    run(
      db,
      "UPDATE posts SET starts_at=?,deadline=?,status='Open',venue=NULL,performer=NULL WHERE id=?",
      starts,
      deadline,
      id,
    );
    run(db, "DELETE FROM pledges WHERE post=?", id);
    for (const to of recipients)
      notice(to, id, "Event rescheduled · confirm again");
    return;
  }
  if (
    ["pledge", "withdraw", "venue", "perform", "cancelEvent"].includes(
      String(action),
    )
  ) {
    check(p.kind === "Event" && p.status !== "Canceled", "Event unavailable.");
    if (action === "cancelEvent") {
      check(
        me === owner || me === p.venue || me === p.performer,
        "Organizer, venue or performer required.",
      );
      run(db, "UPDATE posts SET status='Canceled' WHERE id=?", id);
      for (const r of rows(db, "SELECT person FROM pledges WHERE post=?", id))
        notice(Number(r.person), id, "Event canceled");
      return;
    }
    check(Date.parse(String(p.deadline)) > Date.now(), "Pledging has closed.");
    if (action === "pledge") {
      if (p.pledged) return;
      check(Number(p.seats) < Number(p.capacity), "All seats are taken.");
      run(db, "INSERT INTO pledges VALUES(?,?)", id, me);
    }
    if (action === "withdraw")
      run(db, "DELETE FROM pledges WHERE post=? AND person=?", id, me);
    if (action === "venue") {
      check(me === 4 && !p.venue, "Demo café profile required.");
      run(db, "UPDATE posts SET venue=? WHERE id=?", me, id);
    }
    if (action === "perform") {
      check(me === 5 && !p.performer, "Demo pianist profile required.");
      run(db, "UPDATE posts SET performer=? WHERE id=?", me, id);
    }
    const e = one(
      db,
      "SELECT *, (SELECT count(*) FROM pledges WHERE post=?) AS seats FROM posts WHERE id=?",
      id,
      id,
    );
    const status =
      e.venue && e.performer && Number(e.seats) >= Number(e.threshold)
        ? "Confirmed"
        : "Open";
    if (p.status !== status) {
      run(db, "UPDATE posts SET status=? WHERE id=?", status, id);
      for (const r of rows(db, "SELECT person FROM pledges WHERE post=?", id))
        notice(Number(r.person), id, "Event " + status.toLowerCase());
    }
    return;
  }
  if (action === "offer") {
    check(
      me !== owner &&
        p.status === "Open" &&
        !agreement &&
        ["Tool loan", "Paid work"].includes(String(p.kind)),
      "Request unavailable.",
    );
    const price = p.kind === "Paid work" ? integer(i.price, 0, 100000000) : 0;
    run(
      db,
      "INSERT INTO offers(post,person,terms,price) VALUES(?,?,?,?) ON CONFLICT(post,person) DO UPDATE SET terms=excluded.terms,price=excluded.price",
      id,
      me,
      text(i.terms),
      price,
    );
    notice(owner, id, "New offer");
    return;
  }
  if (action === "accept") {
    check(
      me === owner && p.status === "Open" && !agreement,
      "Request already filled or unavailable.",
    );
    const o = one(
      db,
      "SELECT * FROM offers WHERE id=? AND post=?",
      Number(i.offer),
      id,
    );
    check(o, "Offer unavailable.");
    // Use the accepted copy as the private agreement anchor, so both parties can see it.
    const anchor = id;
    run(
      db,
      "INSERT INTO agreements(post,helper,terms,price,status) VALUES(?,?,?,?,?)",
      anchor,
      o.person,
      o.terms,
      o.price,
      "Accepted",
    );
    run(
      db,
      "UPDATE posts SET status='Covered' WHERE id=? OR root=?",
      master,
      master,
    );
    run(db, "UPDATE offers SET status='Accepted' WHERE id=?", o.id);
    notice(Number(o.person), id, "Your offer was accepted");
    return;
  }
  if (action === "approveThanks") {
    check(
      one(
        db,
        "SELECT id FROM feedback WHERE post=? AND recipient=? AND stars=0",
        id,
        me,
      ),
      "Thank-you unavailable.",
    );
    run(db, "UPDATE feedback SET approved=1 WHERE post=?", id);
    return;
  }
  const a = one(
    db,
    "SELECT a.*,p.author FROM agreements a JOIN posts p ON p.id=a.post WHERE a.post=?",
    id,
  );
  check(
    a && (a.helper === me || owner === me),
    "Only agreement participants can do that.",
  );
  const tell = (label: string) =>
    notice(me === owner ? Number(a.helper) : owner, id, label);
  if (action === "message") {
    check(
      !one(
        db,
        "SELECT 1 FROM blocks WHERE (person=? AND other=?) OR (person=? AND other=?)",
        owner,
        a.helper,
        a.helper,
        owner,
      ),
      "Contact blocked.",
    );
    run(
      db,
      "INSERT INTO messages(agreement,author,body) VALUES(?,?,?)",
      a.id,
      me,
      text(i.body),
    );
    tell("New agreement message");
    return;
  }
  if (action === "feedback") {
    check(
      me === owner && a.status === "Completed",
      "Complete the agreement first.",
    );
    const stars = p.kind === "Paid work" ? integer(i.stars, 1, 5) : 0;
    check(
      !one(db, "SELECT id FROM feedback WHERE post=?", id),
      "Feedback already sent.",
    );
    run(
      db,
      "INSERT INTO feedback(post,author,recipient,body,stars,approved,service) VALUES(?,?,?,?,?,?,?)",
      id,
      me,
      a.helper,
      text(i.body),
      stars,
      stars ? 1 : 0,
      p.kind === "Paid work" ? p.title : "Tool loan",
    );
    tell(stars ? "New service review" : "Thank-you awaiting approval");
    return;
  }
  check(a.status !== "Completed", "Agreement already completed.");
  if (action === "change") {
    check(!a.proposal, "A change is already pending.");
    run(
      db,
      "UPDATE agreements SET proposal=?,proposed_by=?,proposed_price=? WHERE id=?",
      text(i.terms),
      me,
      p.kind === "Paid work" ? integer(i.price, 0, 100000000) : 0,
      a.id,
    );
    tell("Change proposed");
    return;
  }
  if (action === "approveChange" || action === "declineChange") {
    check(
      a.proposal && a.proposed_by !== me,
      "Other participant must respond.",
    );
    if (action === "approveChange") {
      run(
        db,
        "INSERT INTO revisions(agreement,terms,price) VALUES(?,?,?)",
        a.id,
        a.terms,
        a.price,
      );
      run(
        db,
        "UPDATE agreements SET terms=proposal,price=proposed_price WHERE id=?",
        a.id,
      );
    }
    run(
      db,
      "UPDATE agreements SET proposal=NULL,proposed_by=NULL,proposed_price=NULL WHERE id=?",
      a.id,
    );
    tell("Change reviewed");
    return;
  }
  if (action === "handoff") {
    check(
      me === a.helper && a.status === "Accepted",
      "Provider must start the agreement.",
    );
    run(
      db,
      "UPDATE agreements SET status='In progress',pickup=? WHERE id=?",
      text(i.body, 200),
      a.id,
    );
    tell("Agreement started");
    return;
  }
  if (action === "finish") {
    check(
      a.status === "In progress" &&
        me === (p.kind === "Paid work" ? a.helper : owner),
      "Waiting for the other participant.",
    );
    run(
      db,
      "UPDATE agreements SET status='Awaiting confirmation' WHERE id=?",
      a.id,
    );
    tell("Completion proposed");
    return;
  }
  if (action === "complete") {
    check(
      a.status === "Awaiting confirmation" &&
        me === (p.kind === "Paid work" ? owner : a.helper),
      "Waiting for confirmation.",
    );
    run(
      db,
      "UPDATE agreements SET status='Completed',pickup=NULL WHERE id=?",
      a.id,
    );
    run(
      db,
      "UPDATE posts SET status='Completed' WHERE id=? OR root=?",
      master,
      master,
    );
    tell("Agreement completed");
    return;
  }
  throw new Error("Unknown action.");
}
