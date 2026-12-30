// Manage who can use the server. Works while it's running. In Apps/Web:
//   npm run users -- list
//   npm run users -- add Sam             adds Sam and prints an invite code
//   npm run users -- invite Sam          another code, for a new or second phone
//   npm run users -- sign-out Sam        locks out all of Sam's phones
//   npm run users -- remove Sam --yes    deletes Sam and everything they own
//   npm run users -- feedback            what testers sent from Settings, newest first
//   npm run users -- feedback Sam        only Sam's
import "./ts-paths.mjs";

const accounts = await import("../src/app/account/util/accounts.ts");
const { listFeedback } = await import("../src/app/account/util/feedback.ts");

const [command, ...rest] = process.argv.slice(2);
const yes = rest.includes("--yes");
const name = rest.filter((word) => word !== "--yes").join(" ");
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function existing() {
  const user = accounts.findUser(name);
  if (!user) throw new Error(name ? `There's no user called ${name}. Try: list` : "Which user? Add their name.");
  return user;
}

function printInvite(user) {
  console.log(`Invite code for ${user.name}: ${accounts.createInvite(user.id)}`);
  console.log("It works once, within 48 hours. It can't be shown again.");
}

// Control characters could change what the terminal shows, so only line breaks stay.
const plain = (text) => text.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, "");
const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const commands = {
  list() {
    const users = accounts.listUsers();
    if (users.length === 0) console.log("No users yet. Try: add <name>");
    for (const u of users) {
      console.log(`${u.name}: ${count(u.phones, "phone")}, Spotify ${u.spotify ? "connected" : "not connected"}`);
    }
  },
  add: () => printInvite(accounts.addUser(name)),
  invite: () => printInvite(existing()),
  "sign-out"() {
    const user = existing();
    accounts.signOutEverywhere(user.id);
    console.log(`${user.name}'s phones are signed out. Their data is still here.`);
  },
  remove() {
    const user = existing();
    if (!yes) {
      throw new Error(`This deletes ${user.name}, their trips, Spotify login, feedback and drive logs for good. Add --yes to do it.`);
    }
    accounts.removeUser(user.id);
    console.log(`${user.name} and all their data are deleted.`);
  },
  feedback() {
    const sent = listFeedback(name ? existing().id : undefined);
    if (sent.length === 0) console.log("No feedback yet.");
    for (const f of sent) {
      console.log(`${f.name}, ${when.format(f.sentAt)} (app ${plain(f.appVersion)}, ${plain(f.phone)})`);
      console.log(plain(f.message).replace(/^/gm, "  ") + "\n");
    }
  },
};

try {
  if (!Object.hasOwn(commands, command ?? "")) {
    throw new Error(`Commands: ${Object.keys(commands).join(", ")}`);
  }
  commands[command]();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
