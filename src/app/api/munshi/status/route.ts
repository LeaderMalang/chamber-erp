// For the in-app test guide: is the live AI configured? Spends no tokens and reveals no secrets.
// apiKey is false for a local `ant auth login` profile; the guide then waits for a live answer instead.

import { connection } from "next/server";

export async function GET() {
  await connection(); // read the env at request time, not once at build (a key added later must show)
  return Response.json(
    {
      apiKey: !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
      accessCodeRequired: !!process.env.MUNSHI_ACCESS_CODE,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
