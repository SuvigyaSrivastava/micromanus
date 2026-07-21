import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createSupabaseServer, createSupabaseAdmin } from "@/lib/supabase/server";
import { encrypt } from "@/lib/crypto";
import { getModel, PROVIDER_BASE_URLS } from "@/lib/models";

export async function GET() {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [{ data: keys }, { data: profile }] = await Promise.all([
    supabase.from("api_keys").select("provider, model, base_url, key_last4, updated_at").eq("user_id", user.id),
    supabase.from("profiles").select("active_model").eq("id", user.id).single(),
  ]);

  return NextResponse.json({
    providers: (keys || []).map((k) => k.provider),
    keys: keys || [],
    active_model: profile?.active_model || null,
  });
}

export async function DELETE(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { provider } = await request.json();
  if (!provider) return NextResponse.json({ error: "Provider required" }, { status: 400 });

  const admin = createSupabaseAdmin();
  await admin.from("api_keys").delete().eq("user_id", user.id).eq("provider", provider);

  // If the active model belonged to this provider, clear it
  const { data: profile } = await admin
    .from("profiles").select("active_model").eq("id", user.id).single();
  const activeModel = getModel(profile?.active_model || "");
  if (activeModel?.provider === provider) {
    await admin.from("profiles").update({ active_model: null }).eq("id", user.id);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { apiKey, model: modelId, baseUrl } = await request.json();
  const model = getModel(modelId);
  if (!model) return NextResponse.json({ error: "Unknown model." }, { status: 400 });

  const admin = createSupabaseAdmin();

  // No key supplied -> switching active model to a provider whose key is saved
  if (!apiKey) {
    const { data: existing } = await admin
      .from("api_keys")
      .select("provider")
      .eq("user_id", user.id)
      .eq("provider", model.provider)
      .single();
    if (!existing) {
      return NextResponse.json(
        { error: `No saved ${model.provider} key — enter one to use this model.` },
        { status: 400 }
      );
    }
    await admin
      .from("api_keys")
      .update({ model: model.id, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("provider", model.provider);
    await admin.from("profiles").update({ active_model: model.id }).eq("id", user.id);
    return NextResponse.json({ ok: true, switched: true });
  }

  if (apiKey.length < 10)
    return NextResponse.json({ error: "API key looks invalid." }, { status: 400 });

  // Validate with a tiny real call before saving
  try {
    const client = new OpenAI({
      apiKey,
      baseURL: baseUrl || PROVIDER_BASE_URLS[model.provider],
    });
    await client.chat.completions.create({
      model: model.id,
      messages: [{ role: "user", content: "Say ok" }],
      max_tokens: 10,
    });
  } catch (e: any) {
    const detail = e?.error?.message || e?.message || "unknown error";
    const reason =
      e?.status === 401
        ? "The provider rejected this API key."
        : `Validation failed (${e?.status || "?"}): ${detail}`;
    return NextResponse.json({ error: reason }, { status: 400 });
  }

  const { error } = await admin.from("api_keys").upsert(
    {
      user_id: user.id,
      provider: model.provider,
      model: model.id,
      encrypted_key: encrypt(apiKey),
      key_last4: apiKey.slice(-4),
      base_url: baseUrl || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" }
  );
  if (error) return NextResponse.json({ error: "Could not save key." }, { status: 500 });

  await admin.from("profiles").update({ active_model: model.id }).eq("id", user.id);
  return NextResponse.json({ ok: true });
}
