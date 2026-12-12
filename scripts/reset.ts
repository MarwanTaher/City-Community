import { rmSync } from "node:fs";
import { openDB } from "../src/lib/database.ts";
for (const suffix of ["", "-wal", "-shm"])
  rmSync(".demo/community.sqlite" + suffix, { force: true });
openDB().close();
console.log("Restored the fictional Oakwood neighborhood.");
