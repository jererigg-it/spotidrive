// Lets plain Node load the server's own TypeScript files, for the tests and
// for scripts/users.mjs. Node strips the types itself, but it doesn't know the
// "@/" shortcut from tsconfig.json or guess missing file endings.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server" || specifier === "next/headers") {
      return next(specifier + ".js", context);
    }
    const local = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), SRC)
      : /^\.\.?\//.test(specifier) && context.parentURL?.startsWith(SRC.href)
        ? new URL(specifier, context.parentURL)
        : null;
    if (local) {
      const withTs = new URL(local.href + ".ts");
      if (existsSync(fileURLToPath(withTs))) return next(withTs.href, context);
      return next(local.href, context);
    }
    return next(specifier, context);
  },
});
