import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/$/, "");
const headers = (origin: string | null) => ({
  ...(origin && allowedOrigin && origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin || allowedOrigin === "*") return reply({ error: "Origine frontend non configurée." }, 503, origin);
  if (origin && origin !== allowedOrigin) return reply({ error: "Origine non autorisée." }, 403, origin);
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405, origin);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return reply({ error: "Connexion requise." }, 401, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ error: "Service central non configuré." }, 503, origin);

    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data, error } = await db.auth.getUser(authorization.slice(7));
    const user = data?.user;
    if (error || !user) return reply({ error: "Session invalide." }, 401, origin);
    if (!user.email || !user.email_confirmed_at) {
      return reply({ error: "Confirmez votre adresse e-mail avant d'accepter l'invitation." }, 403, origin);
    }

    // Aucun identifiant de boutique fourni par le navigateur : seules les
    // invitations déjà liées à l'utilisateur authentifié peuvent être activées.
    const email = user.email.trim().toLowerCase();
    const { data: invitations, error: lookupError } = await db.from("platform_boutique_memberships")
      .select("boutique_id,email,statut,role")
      .eq("user_id", user.id)
      .eq("statut", "invited");
    if (lookupError) throw lookupError;
    const pending = (invitations ?? []).filter((row) => String(row.email ?? "").toLowerCase() === email && row.role === "owner");
    if (!pending.length) return reply({ activated: 0, message: "Aucune invitation en attente pour ce compte." }, 200, origin);

    let activated = 0;
    for (const invitation of pending) {
      const { error: updateError } = await db.from("platform_boutique_memberships")
        .update({ statut: "active", maj_le: new Date().toISOString() })
        .eq("boutique_id", invitation.boutique_id)
        .eq("user_id", user.id)
        .eq("role", "owner")
        .eq("statut", "invited");
      if (updateError) throw updateError;
      activated++;
    }
    return reply({ activated, message: "Invitation(s) activée(s)." }, 200, origin);
  } catch (error) {
    console.error("tenant-owner-accept", error);
    return reply({ error: "Impossible de finaliser l'activation du compte." }, 500, origin);
  }
});
