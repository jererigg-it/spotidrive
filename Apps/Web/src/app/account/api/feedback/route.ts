// POST /account/api/feedback { message, appVersion, phone } -> 204
// Keeps what a tester wrote in Settings. Who wrote it comes from the phone's
// key, never from the message.
import { NextResponse } from "next/server";
import { MAX_MESSAGE, readFeedback, saveFeedback } from "@/app/account/util/feedback";
import { withUser } from "@/app/account/util/withUser";

export const POST = withUser(async (user, request) => {
  const feedback = readFeedback(await request.json().catch(() => null));
  if (!feedback) {
    return NextResponse.json(
      { error: `Write a message of up to ${MAX_MESSAGE} characters.` },
      { status: 400 },
    );
  }
  saveFeedback(user.id, feedback);
  return new NextResponse(null, { status: 204 });
});
