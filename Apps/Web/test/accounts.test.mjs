// Users, invite codes and the personal keys they're swapped for.
import { dataDir } from "./helpers/setup.mjs";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const a = await import("../src/app/account/util/accounts.ts");
const HOUR = 60 * 60 * 1000;

test("an invite code is swapped for a key that identifies its user", () => {
  const sam = a.addUser("Sam");
  const joined = a.redeemInvite(a.createInvite(sam.id));
  assert.equal(joined.user.id, sam.id);
  assert.equal(a.userByKey(joined.key).name, "Sam");
});

test("an invite code only works once", () => {
  const code = a.createInvite(a.addUser("Once").id);
  assert.ok(a.redeemInvite(code));
  assert.equal(a.redeemInvite(code), null);
});

test("an invite code stops working after two days", () => {
  const now = Date.now();
  const user = a.addUser("Late");
  assert.equal(a.redeemInvite(a.createInvite(user.id, now), now + 48 * HOUR + 1), null);
  assert.ok(a.redeemInvite(a.createInvite(user.id, now), now + 47 * HOUR));
});

test("a new invite replaces the user's unused one", () => {
  const user = a.addUser("Twice");
  const first = a.createInvite(user.id);
  const second = a.createInvite(user.id);
  assert.equal(a.redeemInvite(first), null);
  assert.ok(a.redeemInvite(second));
});

test("a code can be typed in lower case, with spaces or without the dash", () => {
  const user = a.addUser("Typist");
  const code = a.createInvite(user.id);
  assert.match(code, /^[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$/);
  assert.ok(a.redeemInvite(` ${code.toLowerCase().replace("-", " ")} `));
});

test("wrong codes and keys identify nobody", () => {
  for (const bad of ["", "AAAA-AAAA", "x".repeat(5000)]) {
    assert.equal(a.redeemInvite(bad), null);
    assert.equal(a.userByKey(bad), null);
  }
});

test("signing a user out cancels all their keys, and nobody else's", () => {
  const [one, two] = [a.addUser("One"), a.addUser("Two")];
  const oneKeys = [a.redeemInvite(a.createInvite(one.id)).key, a.redeemInvite(a.createInvite(one.id)).key];
  const twoKey = a.redeemInvite(a.createInvite(two.id)).key;
  a.signOutEverywhere(one.id);
  assert.deepEqual(oneKeys.map((k) => a.userByKey(k)), [null, null]);
  assert.equal(a.userByKey(twoKey).id, two.id);
});

test("signing out one phone leaves the user's other phone signed in", () => {
  const user = a.addUser("Two phones");
  const [k1, k2] = [a.redeemInvite(a.createInvite(user.id)).key, a.redeemInvite(a.createInvite(user.id)).key];
  a.signOut(k1);
  assert.equal(a.userByKey(k1), null);
  assert.equal(a.userByKey(k2).id, user.id);
});

test("two users can't share a name, whatever the capitals", () => {
  a.addUser("Alex");
  assert.throws(() => a.addUser("alex"), /already/);
  assert.throws(() => a.addUser("  "), /name/);
  assert.equal(a.findUser("ALEX").name, "Alex");
});

test("removing a user cancels their key and invite", () => {
  const user = a.addUser("Gone");
  const { key } = a.redeemInvite(a.createInvite(user.id));
  const code = a.createInvite(user.id);
  a.removeUser(user.id);
  assert.equal(a.userByKey(key), null);
  assert.equal(a.redeemInvite(code), null);
  assert.equal(a.findUser("Gone"), null);
});

test("neither codes nor keys are readable in the database files", () => {
  const user = a.addUser("Secret");
  const code = a.createInvite(user.id);
  const { key } = a.redeemInvite(a.createInvite(a.addUser("Secret 2").id));
  const files = readdirSync(dataDir).filter((f) => f.includes(".db"));
  assert.ok(files.length > 0);
  for (const f of files) {
    const raw = readFileSync(path.join(dataDir, f), "latin1");
    for (const secret of [code, code.replace("-", ""), key]) assert.ok(!raw.includes(secret), f);
  }
});

test("too many wrong codes pause joining for a while", () => {
  const limit = a.newAttemptLimit(3, 10_000);
  assert.equal(limit.blocked(0), false);
  for (let i = 0; i < 3; i++) limit.failed(i);
  assert.equal(limit.blocked(5), true);
  assert.equal(limit.blocked(10_003), false);
});
