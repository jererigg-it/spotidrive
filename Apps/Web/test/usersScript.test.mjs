// The command Jerry uses to manage users: npm run users -- <command> [name]
import { dataDir } from "./helpers/setup.mjs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";

const { addUser, redeemInvite, userByKey } = await import("../src/app/account/util/accounts.ts");
const { saveFeedback } = await import("../src/app/account/util/feedback.ts");

function users(...args) {
  const run = spawnSync(process.execPath, ["scripts/users.mjs", ...args], {
    encoding: "utf8", env: { ...process.env, DATA_DIR: dataDir },
  });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}
const codeIn = (out) => /[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(out)?.[0];

test("add, invite, sign out and remove", () => {
  const added = users("add", "Sam", "Lee");
  assert.ok(added.ok, added.out);
  const first = redeemInvite(codeIn(added.out));
  assert.equal(first.user.name, "Sam Lee");
  assert.match(users("list").out, /Sam Lee.*1 phone/);

  const second = redeemInvite(codeIn(users("invite", "sam lee").out));
  assert.equal(second.user.id, first.user.id);

  users("sign-out", "Sam Lee");
  assert.equal(userByKey(second.key), null);

  const asked = users("remove", "Sam Lee");
  assert.equal(asked.ok, false);
  assert.match(users("list").out, /Sam Lee/);
  assert.ok(users("remove", "Sam Lee", "--yes").ok);
  assert.doesNotMatch(users("list").out, /Sam Lee/);
});

test("mistakes are explained, not crashes", () => {
  for (const args of [[], ["dance"], ["invite", "Nobody"], ["add"]]) {
    const { ok, out } = users(...args);
    assert.equal(ok, false, args.join(" "));
    assert.doesNotMatch(out, /\n\s+at /);
  }
});

test("feedback: everyone's or one person's, newest first", () => {
  assert.match(users("feedback").out, /No feedback yet/);
  const ids = ["Ann", "Ben"].map((name) => addUser(name).id);
  const from = (id, message, at) => saveFeedback(id, { message, appVersion: "1.0.0", phone: "samsung SM-S911B" }, at);
  from(ids[0], "too loud", 1000);
  from(ids[1], "line one\nline two \u001b[2Jgone", 2000);

  const all = users("feedback");
  assert.ok(all.ok, all.out);
  assert.ok(all.out.indexOf("line two") < all.out.indexOf("too loud"));
  assert.match(all.out, /Ben.*app 1\.0\.0.*samsung SM-S911B/);
  assert.match(all.out, /line one\n\s*line two/);
  // Nothing a tester types can control Jerry's terminal.
  assert.doesNotMatch(all.out, /\u001b/);

  const anns = users("feedback", "ann");
  assert.match(anns.out, /too loud/);
  assert.doesNotMatch(anns.out, /line one/);
  assert.equal(users("feedback", "Nobody").ok, false);
});
