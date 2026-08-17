# expo-sqlite Android NPE repro

Minimal reproduction for an `expo-sqlite` Android bug: **tearing down a JS
runtime that still has open SQLite connections (process stays alive)
double-closes native database handles**, and the dangling-pointer close lands
on connections the *next* runtime freshly opens. From then on, every
`execAsync`/`prepareAsync` on those files rejects with:

```
Call to function 'NativeDatabase.prepareAsync' has been rejected.
→ Caused by: java.lang.NullPointerException: java.lang.NullPointerException
```

A plain `openDatabaseAsync()` retry returns the same poisoned cached
`NativeDatabase` and keeps failing; only
`openDatabaseAsync(name, { useNewConnection: true })` recovers.

## Run it

```sh
npm install
npx expo start --android   # Android emulator (reproduced on an Android 16 AVD, Expo Go)
```

The app probes 4 database files on every runtime start (fresh open +
`CREATE TABLE` + `INSERT`), shows the results on screen and in the Metro logs,
then leaves connections open — including duplicate wrappers of the same files
and a dropped-and-GC'd duplicate (`repro.js`).

**Press `r` in the Metro terminal to reload the JS runtime. Repeat.**
In our runs the probes started failing after 1–2 reloads and stayed failed on
every subsequent reload.

## Sample output (bricked state)

```
PROBE repro_a.db: FAILED — Call to function 'NativeDatabase.execAsync' has been rejected. | → Caused by: java.lang.NullPointerException: java.lang.NullPointerException
  plain reopen: FAILED — Call to function 'NativeDatabase.prepareAsync' has been rejected. | → Caused by: java.lang.NullPointerException: java.lang.NullPointerException
  useNewConnection reopen: OK
...
PROBE SUMMARY: 4/4 databases bricked at start
```

## Why this matters in production

Apps that keep their process alive across activity recreation (e.g. a
foreground location service) hit exactly this state in the wild: each "app
restart" is a new JS runtime in the same process, so the corruption persists
across restarts and the app's SQLite storage is bricked until the OS process
finally dies.

See the linked expo/expo issue for the full root-cause analysis
(`sharedObjectDidRelease()` closing unconditionally + C++ `sqlite3_close()`
never nulling `db`).
