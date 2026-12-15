import test from "node:test";
import assert from "node:assert/strict";
import { openDB, snapshot, one, run } from "../src/lib/database.ts";
import { mutate } from "../src/lib/actions.ts";
test("membership boundaries and widening isolate original discussion", () => {
  const db = openDB(":memory:");
  try {
    assert.equal(
      snapshot(db, 7).posts.some((p) => p.id === 2),
      false,
    );
    assert.throws(() =>
      mutate(db, 7, { action: "reply", post: 2, body: "Wrong building" }),
    );
    mutate(db, 2, { action: "reply", post: 2, body: "Original thread" });
    mutate(db, 2, {
      action: "widen",
      post: 2,
      title: "Drill requested",
      body: "Public handoff only",
    });
    const widened = snapshot(db, 7).posts.find((p) => p.root === 2)!;
    assert.ok(widened);
    assert.equal(
      snapshot(db, 7).notes.some((n) => n.body === "Original thread"),
      false,
    );
    mutate(db, 7, { action: "offer", post: widened.id, terms: "Until Sunday" });
    mutate(db, 2, {
      action: "accept",
      post: widened.id,
      offer: one(db, "select max(id) as id from offers").id,
    });
    assert.throws(() =>
      mutate(db, 1, { action: "offer", post: 2, terms: "Second offer" }),
    );
  } finally {
    db.close();
  }
});
test("loan, bilateral change, return, private messages and approved thank-you", () => {
  const db = openDB(":memory:");
  try {
    const doIt = (person: number, action: string, fields = {}) =>
      mutate(db, person, { post: 2, action, ...fields });
    doIt(1, "offer", { terms: "Back by Saturday" });
    doIt(2, "accept", { offer: 1 });
    doIt(1, "handoff", { body: "Lobby" });
    doIt(2, "change", { terms: "Back by Sunday" });
    assert.throws(() => doIt(2, "approveChange"));
    doIt(1, "approveChange");
    doIt(1, "message", { body: "Meet downstairs" });
    assert.equal(snapshot(db, 3).messages.length, 0);
    doIt(2, "finish");
    doIt(1, "complete");
    doIt(2, "feedback", { body: "Thanks Demo Lender!" });
    assert.equal(
      snapshot(db, 3).feedback.some((f) => f.post === 2),
      false,
    );
    doIt(1, "approveThanks");
    assert.ok(snapshot(db, 3).feedback.some((f) => f.post === 2));
    assert.equal(
      one(db, "select pickup from agreements where post=2").pickup,
      null,
    );
  } finally {
    db.close();
  }
});
test("paid job preserves agreed quote, authorizes completion and one review", () => {
  const db = openDB(":memory:");
  try {
    const act = (n: number, action: string, f = {}) =>
      mutate(db, n, { post: 3, action, ...f });
    act(3, "offer", { terms: "Fit two shelves", price: 6500 });
    act(8, "accept", { offer: 1 });
    act(3, "change", { terms: "Add materials", price: 7500 });
    act(8, "declineChange");
    assert.equal(
      one(db, "select price from agreements where post=3").price,
      6500,
    );
    act(3, "handoff", { body: "Starting Monday" });
    act(3, "finish");
    assert.throws(() => act(3, "complete"));
    act(8, "complete");
    act(8, "feedback", { body: "Good work", stars: 5 });
    assert.throws(() => act(8, "feedback", { body: "Again", stars: 4 }));
  } finally {
    db.close();
  }
});
test("pledges are idempotent, bounded and notify on confirmation and cancellation", () => {
  const db = openDB(":memory:");
  try {
    run(db, "update posts set capacity=6 where id=1");
    mutate(db, 1, { post: 1, action: "pledge" });
    mutate(db, 1, { post: 1, action: "pledge" });
    mutate(db, 6, { post: 1, action: "pledge" });
    assert.equal(
      one(db, "select status from posts where id=1").status,
      "Confirmed",
    );
    assert.throws(() => mutate(db, 4, { post: 1, action: "pledge" }));
    mutate(db, 5, { post: 1, action: "cancelEvent" });
    assert.equal(
      snapshot(db, 1).notices.filter((n) => n.label === "Event canceled")
        .length,
      1,
    );
  } finally {
    db.close();
  }
});
test("invites are one-time and a building remains private until redeemed", () => {
  const db = openDB(":memory:");
  try {
    mutate(db, 6, { action: "invite", space: 4 });
    const { code } = one(db, "select code from invites");
    assert.equal(
      snapshot(db, 1).posts.some((p) => p.id === 5),
      false,
    );
    mutate(db, 1, { action: "redeem", code });
    assert.ok(snapshot(db, 1).posts.some((p) => p.id === 5));
    assert.throws(() => mutate(db, 2, { action: "redeem", code }));
  } finally {
    db.close();
  }
});
test("direct chats require consent and honor blocks", () => {
  const db = openDB(":memory:");
  try {
    mutate(db, 1, { action: "contact", to: 3 });
    const msg = { action: "direct", id: 1, body: "Thanks!" };
    assert.throws(() => mutate(db, 1, msg));
    mutate(db, 3, { action: "allowContact", id: 1 });
    mutate(db, 1, msg);
    assert.equal(snapshot(db, 2).direct.length, 0);
    mutate(db, 3, { action: "blockContact", id: 1 });
    assert.throws(() => mutate(db, 1, msg));
  } finally {
    db.close();
  }
});
test("rescheduling clears commitments and notifies each affected participant", () => {
  const db = openDB(":memory:");
  try {
    const future = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString();
    mutate(db, 4, {
      action: "reschedule",
      post: 1,
      starts: future(10),
      deadline: future(9),
    });
    const p = snapshot(db, 2).posts.find((p) => p.id === 1)!;
    assert.equal(p.seats, 0);
    assert.equal(p.venue, null);
    assert.equal(p.performer, null);
    assert.equal(snapshot(db, 2).notices.length, 1);
    mutate(db, 4, { action: "venue", post: 1 });
    mutate(db, 5, { action: "perform", post: 1 });
  } finally {
    db.close();
  }
});
