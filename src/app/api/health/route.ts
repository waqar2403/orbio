// A public page that only says the server is up. Render checks it before sending traffic to a new
// deploy, and a scheduled job in Supabase calls it every 5 minutes so the free Render plan never sleeps.
export function GET() {
  return Response.json({ ok: true });
}
