// Feedback testers send from Settings.
import { dataDir } from "./helpers/setup.mjs";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";

// A database from before feedback existed, as on the live server.
mkdirSync(dataDir, { recursive: true });
const old = new DatabaseSync(path.join(dataDir, "spotidrive.db"));
old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at INTEGER NOT NULL, ending TEXT);
  INSERT INTO users VALUES ('old-id', 'Olive', 1, NULL);`);
old.close();

const accounts = await import("../src/app/account/util/accounts.ts");
const { MAX_MESSAGE, listFeedback, readFeedback, saveFeedback } = await import("../src/app/account/util/feedback.ts");

const sent = (message) => ({ message, appVersion: "1.0.0", phone: "samsung SM-S911B" });

test("an older database can take feedback straight away", () => {
  saveFeedback("old-id", sent("still here"));
  assert.deepEqual(listFeedback("old-id").map((f) => [f.name, f.message]), [["Olive", "still here"]]);
});

test("feedback is kept exactly, newest first, under the right person", () => {
  const ann = accounts.addUser("Ann").id;
  const ben = accounts.addUser("Ben").id;
  const tricky = "It didn't stop 😢\nThen \"this\" played'); DROP TABLE feedback;--";
  saveFeedback(ann, sent("first"), 1000);
  saveFeedback(ben, sent("from Ben"), 2000);
  saveFeedback(ann, sent(tricky), 3000);

  assert.deepEqual(listFeedback(ann), [
    { name: "Ann", sentAt: 3000, message: tricky, appVersion: "1.0.0", phone: "samsung SM-S911B" },
    { name: "Ann", sentAt: 1000, message: "first", appVersion: "1.0.0", phone: "samsung SM-S911B" },
  ]);
  const everyone = listFeedback().map((f) => f.message);
  assert.ok(everyone.indexOf(tricky) < everyone.indexOf("from Ben"));
  assert.ok(everyone.indexOf("from Ben") < everyone.indexOf("first"));
});

test("removing a user deletes their feedback, and nobody else's", () => {
  const cat = accounts.addUser("Cat").id;
  const dan = accounts.addUser("Dan").id;
  saveFeedback(cat, sent("from Cat"));
  saveFeedback(dan, sent("from Dan"));
  accounts.removeUser(cat);
  assert.deepEqual(listFeedback(cat), []);
  assert.equal(listFeedback(dan).length, 1);
});

test("a message is needed, and can't be endless", () => {
  for (const body of [null, "hello", {}, { message: 5 }, { message: "" }, { message: " \n " }, { message: "a".repeat(MAX_MESSAGE + 1) }]) {
    assert.equal(readFeedback(body), null, JSON.stringify(body)?.slice(0, 40));
  }
  assert.equal(readFeedback({ message: "a".repeat(MAX_MESSAGE) }).message.length, MAX_MESSAGE);
  assert.equal(readFeedback({ message: "  hi\nthere \n" }).message, "hi\nthere");
});

test("odd details about the phone don't lose the message", () => {
  assert.deepEqual(readFeedback({ message: "hi" }), { message: "hi", appVersion: "unknown", phone: "unknown" });
  assert.deepEqual(readFeedback({ message: "hi", appVersion: {}, phone: " " }), { message: "hi", appVersion: "unknown", phone: "unknown" });
  assert.equal(readFeedback({ message: "hi", phone: "x".repeat(500) }).phone.length, 100);
});
