import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import {
  FACEBOOK_LOGIN_SCOPES,
  INSTAGRAM_LOGIN_SCOPES,
  isMetaConfigured,
} from "@/lib/social/meta";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const brandId = req.nextUrl.searchParams.get("brandId");
    if (!brandId) {
      return NextResponse.json(
        { error: "brandId is required" },
        { status: 400 }
      );
    }

    const { data: accounts, error } = await supabase
      .from("social_accounts")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("platform", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      metaConfigured: isMetaConfigured(),
      facebookScopes: FACEBOOK_LOGIN_SCOPES,
      instagramScopes: INSTAGRAM_LOGIN_SCOPES,
      accounts: accounts ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounts" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = req.nextUrl.searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json(
        { error: "accountId is required" },
        { status: 400 }
      );
    }

    // Verify ownership first
    const { data: acc } = await supabase
      .from("social_accounts")
      .select("id")
      .eq("id", accountId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!acc) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const admin = createServiceRoleClient();
    await admin
      .from("social_account_credentials")
      .delete()
      .eq("social_account_id", accountId)
      .eq("owner_id", user.id);

    const { error } = await supabase
      .from("social_accounts")
      .delete()
      .eq("id", accountId)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to disconnect" },
      { status: 500 }
    );
  }
}

