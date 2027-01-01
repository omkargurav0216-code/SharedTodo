import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function decodeBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

async function verifyPin(
  pin: string,
  profile: { salt: string; hash: string; iterations: number },
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: decodeBase64(profile.salt),
        iterations: profile.iterations,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );

  const expected = decodeBase64(profile.hash);

  if (derived.length !== expected.length) return false;

  let difference = 0;
  for (let i = 0; i < derived.length; i++) {
    difference |= derived[i] ^ expected[i];
  }

  return difference === 0;
}

async function createRateLimitKey(
  profileId: string,
  ip: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${profileId}:${ip}`),
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const { profileId, pin } = await req.json();

    if (
      typeof profileId !== "string" ||
      !["mayur", "omkar", "pranay"].includes(profileId) ||
      typeof pin !== "string" ||
      !/^\d{4}$/.test(pin)
    ) {
      return jsonResponse({ error: "Invalid profile or PIN." }, 400);
    }

    const profiles = JSON.parse(
      Deno.env.get("PROFILE_CONFIG") ?? "{}",
    );

    const profile = profiles[profileId];

    if (
      !profile ||
      typeof profile.email !== "string" ||
      typeof profile.salt !== "string" ||
      typeof profile.hash !== "string" ||
      typeof profile.iterations !== "number"
    ) {
      return jsonResponse({ error: "Login is not configured." }, 500);
    }

    const rateLimitSecret = Deno.env.get("RATE_LIMIT_SECRET");
    if (!rateLimitSecret) {
      return jsonResponse({ error: "Login is not configured." }, 500);
    }

    const serviceKeys = JSON.parse(
      Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}",
    );

    const serviceRoleKey =
      serviceKeys.default ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    const supabaseUrl = Deno.env.get("SUPABASE_URL");

    if (!serviceRoleKey || !supabaseUrl) {
      return jsonResponse({ error: "Server configuration error." }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ip =
      req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-real-ip") ??
      forwardedFor?.split(",")[0]?.trim() ??
      "unknown";

    const rateLimitKey = await createRateLimitKey(
      profileId,
      ip,
      rateLimitSecret,
    );

    const { data: allowed, error: rateError } = await admin.rpc(
      "consume_profile_login_attempt",
      { p_key_hash: rateLimitKey },
    );

    if (rateError) {
      console.error("Rate-limit check failed:", rateError.message);
      return jsonResponse({ error: "Unable to verify login." }, 500);
    }

    if (!allowed) {
      return jsonResponse(
        { error: "Too many attempts. Try again in 15 minutes." },
        429,
      );
    }

    const valid = await verifyPin(pin, profile);

    if (!valid) {
      return jsonResponse({ error: "Incorrect PIN." }, 401);
    }

    const { data, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: profile.email,
    });

    if (error || !data?.properties?.hashed_token) {
      console.error("Token generation failed:", error?.message);
      return jsonResponse({ error: "Unable to sign in." }, 500);
    }

    return jsonResponse({
      token_hash: data.properties.hashed_token,
    });
  } catch (error) {
    console.error("Profile login error:", error);
    return jsonResponse({ error: "Unable to process login." }, 500);
  }
});