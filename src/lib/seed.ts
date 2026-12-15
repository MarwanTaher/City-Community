import type { DatabaseSync } from "node:sqlite";
export function seed(db: DatabaseSync) {
  const people = [
    ["Demo Lender", "DL", "Neighborhood resident · amateur gardener", "peach"],
    ["Demo Borrower", "DB", "Maple House resident · weekend maker", "lilac"],
    ["Demo Maker", "DM", "Shelf fitting · furniture assembly", "mint"],
    ["Demo Corner Café", "DC", "Local café · hosting space", "gold"],
    ["Demo Pianist", "DP", "Jazz pianist · live performances", "rose"],
    ["Demo Steward", "DS", "Neighborhood steward · demo moderator", "blue"],
    ["Demo Reader", "DR", "Cedar House resident · book collector", "lilac"],
    ["Demo Customer", "DC", "Street gardener · plant swaps", "mint"],
  ];
  people.forEach((p) =>
    db
      .prepare("INSERT INTO people(name,initials,bio,color) VALUES(?,?,?,?)")
      .run(...p),
  );
  db.exec(
    "INSERT INTO groups_ VALUES(1,'Oakwood','Neighborhood',NULL),(2,'Maple Street','Street',1),(3,'Maple House','Building',2),(4,'Cedar House','Building',2)",
  );
  for (let id = 1; id <= 8; id++) {
    for (const group of [
      1,
      2,
      ...([1, 2, 3].includes(id) ? [3] : id === 7 ? [4] : []),
    ])
      db.prepare("INSERT INTO membership VALUES(?,?)").run(id, group);
  }
  const time = (days: number) =>
    new Date(Date.now() + days * 86400000).toISOString();
  const post = db.prepare(
    "INSERT INTO posts(author,space,kind,title,body,created) VALUES(?,?,?,?,?,?)",
  );
  post.run(
    4,
    1,
    "Event",
    "Jazz in the courtyard",
    "Join pianist Demo Pianist for an intimate evening at Demo Corner Café. Grab a seat, bring a friend and help make the show happen.",
    time(-0.15),
  );
  db.prepare(
    "UPDATE posts SET capacity=8,threshold=6,venue=4,performer=5,deadline=? WHERE id=1",
  ).run(time(6));
  db.exec("INSERT INTO pledges VALUES(1,2),(1,3),(1,7),(1,8)");
  post.run(
    2,
    3,
    "Tool loan",
    "Could I borrow a cordless drill?",
    "I’m putting up a little bookshelf this weekend. Happy to meet in the Maple House lobby and return it the same afternoon.",
    time(-0.04),
  );
  post.run(
    8,
    2,
    "Paid work",
    "A hand fitting two shelves",
    "Looking for someone to fit two oak shelves in my hallway. Please send your quote and availability.",
    time(-0.08),
  );
  post.run(
    3,
    2,
    "Announcement",
    "Plant swap on Maple Street",
    "Bring a cutting or a spare pot to the courtyard this Sunday. Beginners welcome.",
    time(-0.2),
  );
  post.run(
    7,
    4,
    "Tool loan",
    "Does anyone have a step ladder?",
    "Looking to borrow a ladder from someone in Cedar House.",
    time(-0.25),
  );
  post.run(
    1,
    2,
    "Paid work",
    "Hallway shelf fitting",
    "Two pine shelves fitted in the entryway.",
    time(-15),
  );
  post.run(
    2,
    3,
    "Tool loan",
    "Drill for my window box",
    "An afternoon loan for a small project.",
    time(-10),
  );
  db.exec(`UPDATE posts SET status='Completed' WHERE id IN (6,7);
    INSERT INTO agreements(post,helper,terms,price,status) VALUES(6,3,'Fit two pine shelves',6500,'Completed'),(7,3,'Return same afternoon',0,'Completed');
    INSERT INTO feedback(post,author,recipient,body,stars,approved,service) VALUES
    (6,1,3,'Both shelves are level and the price matched the quote.',5,1,'Hallway shelf fitting'),
    (7,2,3,'Demo Maker lent me her drill and showed me how to use it.',0,1,'Tool loan');
    INSERT INTO notes(post,author,body) VALUES(1,5,'Looking forward to playing for everyone!');`);
}
