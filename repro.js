// Repro for: Android JS-runtime teardown with open SQLite connections
// double-closes native database handles, bricking the NEXT runtime's fresh
// opens of the same files with:
//   Call to function 'NativeDatabase.execAsync' has been rejected.
//   → Caused by: java.lang.NullPointerException: java.lang.NullPointerException
// (and the same for prepareAsync).
//
// Each runtime start PROBES the database files (fresh open + statement),
// then ARMS the trigger state: connections left open, including duplicate
// wrappers of the same file, plus a dropped-and-GC'd duplicate.
// Reload the JS runtime repeatedly (press `r` in the Metro terminal); after
// a few reloads every probe starts failing — and keeps failing on every
// subsequent reload.
import * as SQLite from "expo-sqlite";

const DB_NAMES = ["repro_a.db", "repro_b.db", "repro_c.db", "repro_d.db"];

// Strong refs so the connections stay open until the runtime is torn down.
const leaked = [];

function errMsg(err) {
  return err instanceof Error ? err.message.replace(/\n/g, " | ") : String(err);
}

async function forceGc() {
  if (typeof globalThis.gc !== "function") return;
  for (let i = 0; i < 5; i++) {
    globalThis.gc();
    await new Promise((r) => setTimeout(r, 100));
  }
}

export async function runRepro(log) {
  log("=== runtime start ===");

  let broken = 0;
  for (const name of DB_NAMES) {
    // PROBE: what any app does on startup — open and use the database.
    try {
      const db = await SQLite.openDatabaseAsync(name);
      await db.execAsync("CREATE TABLE IF NOT EXISTS t (x INTEGER)");
      await db.runAsync("INSERT INTO t VALUES (1)");
      leaked.push(db);
      log(`PROBE ${name}: OK`);
    } catch (err) {
      broken += 1;
      log(`PROBE ${name}: FAILED — ${errMsg(err)}`);
      // A plain reopen returns the same poisoned cached NativeDatabase:
      try {
        const again = await SQLite.openDatabaseAsync(name);
        await again.runAsync("INSERT INTO t VALUES (2)");
        log(`  plain reopen: OK`);
      } catch (err2) {
        log(`  plain reopen: FAILED — ${errMsg(err2)}`);
      }
      // ...while a cache-bypassing open recovers:
      try {
        const fresh = await SQLite.openDatabaseAsync(name, { useNewConnection: true });
        await fresh.runAsync("INSERT INTO t VALUES (3)");
        leaked.push(fresh);
        log(`  useNewConnection reopen: OK`);
      } catch (err3) {
        log(`  useNewConnection reopen: FAILED — ${errMsg(err3)}`);
      }
    }
  }
  log(`PROBE SUMMARY: ${broken}/${DB_NAMES.length} databases bricked at start`);

  // ARM: leave a duplicate wrapper of each file open, and drop one more
  // duplicate with a forced GC pass. Now reload the runtime (press `r`).
  for (const name of DB_NAMES) {
    try {
      leaked.push(await SQLite.openDatabaseAsync(name));
      let doomed = await SQLite.openDatabaseAsync(name);
      doomed = null;
    } catch (err) {
      log(`arm ${name}: FAILED — ${errMsg(err)}`);
    }
  }
  await forceGc();
  log(`ARMED (${leaked.length} live connections + GC'd dups) — press "r" to reload`);
}
