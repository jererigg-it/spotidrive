import { cookies } from "next/headers";

export async function registerCook(
  name: string,
  value: string,
  expires?: Date,
  maxAge?: number,
) {
  const cookieStore = await cookies();
  cookieStore.set(name, value, {
    expires: expires,
    maxAge: maxAge,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}

export async function removeCook(name: string) {
  const cookieStore = await cookies();
  cookieStore.delete(name);
}
