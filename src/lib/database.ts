import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { schema } from "./schema.ts";
import { seed } from "./seed.ts";
export function openDB(
  file = resolve(
    ".demo",
    process.env.DEMO_TEST_DB === "1" ? "test.sqlite" : "community.sqlite",
  ),
) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE;",
  );
  try {
    if (
      !db.prepare("SELECT name FROM sqlite_master WHERE name='people'").get()
    ) {
      db.exec(schema);
      seed(db);
    }
    if (
      !db
        .prepare(
          "SELECT name FROM pragma_table_info('posts') WHERE name='starts_at'",
        )
        .get()
    ) {
      db.exec(
        "ALTER TABLE posts ADD COLUMN starts_at TEXT; UPDATE posts SET starts_at=strftime('%Y-%m-%dT%H:%M:%fZ', deadline,'+1 day') WHERE kind='Event'",
      );
      db.exec(
        "CREATE TABLE event_history(id INTEGER PRIMARY KEY, post INTEGER REFERENCES posts, starts_at TEXT, deadline TEXT, previous_seats INTEGER, revised_at TEXT)",
      );
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return db;
}
export type DB = DatabaseSync;
export type Row = Record<string, string | number | null>;
export const rows = (db: DB, sql: string, ...args: SQLInputValue[]) =>
  db.prepare(sql).all(...args) as Row[];
export const one = (db: DB, sql: string, ...args: SQLInputValue[]) =>
  rows(db, sql, ...args)[0];
export const run = (db: DB, sql: string, ...args: SQLInputValue[]) =>
  db.prepare(sql).run(...args);
export function requireThat(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export function createSession(db: DB, person: number) {
  requireThat(
    one(db, "SELECT id FROM people WHERE id=?", person),
    "Unknown demo identity",
  );
  const token = randomUUID();
  run(db, "INSERT INTO sessions VALUES(?,?)", token, person);
  return token;
}
export const visible = (db: DB, p: number) =>
  rows(
    db,
    `SELECT p.*,u.name,u.initials,u.color,g.name AS community,
 (SELECT count(*) FROM pledges WHERE post=p.id) AS seats,
 EXISTS(SELECT 1 FROM pledges WHERE post=p.id AND person=?) AS pledged,
 (SELECT count(*) FROM notes WHERE post=p.id) AS replies
 FROM posts p JOIN people u ON u.id=p.author JOIN groups_ g ON g.id=p.space
 JOIN membership m ON m.space=p.space AND m.person=?
 WHERE NOT EXISTS(SELECT 1 FROM blocks WHERE (person=? AND other=p.author) OR (person=p.author AND other=?))
 ORDER BY p.created DESC`,
    p,
    p,
    p,
    p,
  );
export function snapshot(db: DB, person: number) {
  const posts = visible(db, person);
  const ids = new Set(posts.map((p) => p.id));
  const permitted = (r: Row) => ids.has(r.post);
  const agreements = rows(
    db,
    `SELECT a.*,p.author FROM agreements a JOIN posts p ON p.id=a.post WHERE a.helper=? OR p.author=?`,
    person,
    person,
  );
  const myAgreements = new Set(agreements.map((a) => a.id));
  return {
    person,
    people: rows(db, "SELECT * FROM people"),
    groups: rows(
      db,
      "SELECT g.* FROM groups_ g JOIN membership m ON g.id=m.space WHERE m.person=?",
      person,
    ),
    posts,
    offers: rows(
      db,
      "SELECT o.* FROM offers o JOIN posts p ON p.id=o.post WHERE p.author=? OR o.person=?",
      person,
      person,
    ).filter(permitted),
    agreements,
    notes: rows(db, "SELECT * FROM notes").filter(permitted),
    messages: rows(db, "SELECT * FROM messages").filter((m) =>
      myAgreements.has(m.agreement),
    ),
    feedback: rows(
      db,
      "SELECT * FROM feedback WHERE approved=1 OR recipient=? OR author=?",
      person,
      person,
    ).filter(permitted),
    notices: rows(
      db,
      "SELECT * FROM notices WHERE person=? ORDER BY id DESC",
      person,
    ).filter(permitted),
    invites:
      person === 6
        ? rows(
            db,
            "SELECT code,space FROM invites WHERE used IS NULL AND expires>? ORDER BY rowid DESC",
            new Date().toISOString(),
          )
        : [],
    contacts: rows(
      db,
      "SELECT * FROM contacts WHERE sender=? OR recipient=?",
      person,
      person,
    ),
    direct: rows(
      db,
      "SELECT d.* FROM direct_messages d JOIN contacts c ON c.id=d.thread WHERE c.sender=? OR c.recipient=?",
      person,
      person,
    ),
    reports: rows(
      db,
      person === 6
        ? "SELECT r.* FROM reports r JOIN posts p ON p.id=r.post WHERE p.author!=6 AND r.author!=6"
        : "SELECT * FROM reports WHERE author=?",
      ...(person === 6 ? [] : [person]),
    ),
    proposals: rows(
      db,
      person === 6
        ? "SELECT * FROM proposals"
        : "SELECT * FROM proposals WHERE author=?",
      ...(person === 6 ? [] : [person]),
    ),
  };
}
export type Snapshot = ReturnType<typeof snapshot>;
