// POST /account/api/join { code } -> { key, name }
// Swaps an invite code for this phone's personal key. The only route that
// works without a key, so wrong guesses are limited.
import { NextResponse } from "next/server";
import { newAttemptLimit, redeemInvite } from "@/app/account/util/accounts";

const g = globalThis as typeof globalThis & {
  __spotidriveJoins?: ReturnType<typeof newAttemptLimit>;
};
const guesses = (g.__spotidriveJoins ??= newAttemptLimit(20, 15 * 60 * 1000));

export async function POST(request: Request) {
  if (guesses.blocked()) {
    return NextResponse.json({ error: "Too many wrong codes. Try again in 15 minutes." }, { status: 429 });
  }
  const body = await request.json().catch(() => null);
  const joined = typeof body?.code === "string" ? redeemInvite(body.code) : null;
  if (!joined) {
    guesses.failed();
    return NextResponse.json(
      { error: "That code is wrong, used or expired. Ask for a new one." },
      { status: 400 },
    );
  }
  return NextResponse.json(
    { key: joined.key, name: joined.user.name },
    { headers: { "Cache-Control": "no-store" } },
  );
}
