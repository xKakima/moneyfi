import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("Database keepalive is missing its CRON_SECRET.");
    return Response.json({ error: "The keepalive service is not configured." }, { status: 503 });
  }

  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    console.error("Database keepalive is missing its Supabase URL or anon key.");
    return Response.json({ error: "The keepalive service is not configured." }, { status: 503 });
  }

  const supabase = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  try {
    const { data, error } = await supabase.rpc("ping_database");
    if (error) {
      console.error("Could not ping the Supabase database.", error);
      return Response.json({ error: "Could not ping the database." }, { status: 502 });
    }

    return Response.json({ data });
  } catch (error) {
    console.error("Database keepalive request failed.", error);
    return Response.json({ error: "Could not ping the database." }, { status: 502 });
  }
}
