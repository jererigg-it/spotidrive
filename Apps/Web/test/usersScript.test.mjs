// The command Jerry uses to manage users: npm run users -- <command> [name]
import { dataDir } from "./helpers/setup.mjs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";

const { redeemInvite, userByKey } = await import("../src/app/account/util/accounts.ts");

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
