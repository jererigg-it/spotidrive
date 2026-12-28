// Manage who can use the server. Works while it's running. In Apps/Web:
//   npm run users -- list
//   npm run users -- add Sam             adds Sam and prints an invite code
//   npm run users -- invite Sam          another code, for a new or second phone
//   npm run users -- sign-out Sam        locks out all of Sam's phones
//   npm run users -- remove Sam --yes    deletes Sam and everything they own
import "./ts-paths.mjs";

const accounts = await import("../src/app/account/util/accounts.ts");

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
      throw new Error(`This deletes ${user.name}, their trips, Spotify login and drive logs for good. Add --yes to do it.`);
    }
    accounts.removeUser(user.id);
    console.log(`${user.name} and all their data are deleted.`);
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
