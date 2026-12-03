import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";

const BUCKET_NAME = "social-media";
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25MB
const ALLOWED_MIME_PREFIXES = ["image/", "video/", "audio/"];

async function ensureBucketExists() {
  const admin = createServiceRoleClient();
  const { data: buckets } = await admin.storage.listBuckets();
  const exists = (buckets ?? []).some((b) => b.name === BUCKET_NAME);
  if (!exists) {
    await admin.storage.createBucket(BUCKET_NAME, {
      public: true,
      fileSizeLimit: MAX_FILE_BYTES,
    });
  }
}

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
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const folder = req.nextUrl.searchParams.get("folder");
    const assetType = req.nextUrl.searchParams.get("assetType");
    const search = req.nextUrl.searchParams.get("search");

    let query = supabase
      .from("media_assets")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false });

    if (folder && folder !== "All") {
      query = query.eq("folder", folder);
    }
    if (assetType && assetType !== "All") {
      query = query.eq("asset_type", assetType);
    }
    if (search) {
      query = query.or(
        `file_name.ilike.%${search}%,notes.ilike.%${search}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ assets: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load media" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const brandId = String(formData.get("brandId") || "");
    const assetType = String(formData.get("assetType") || "product_photo");
    const folder = String(formData.get("folder") || "General");
    const notes = String(formData.get("notes") || "");
    const tagsRaw = String(formData.get("tags") || "");
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (!brandId || !file) {
      return NextResponse.json(
        { error: "brandId and file are required" },
        { status: 400 }
      );
    }

    // Verify brand ownership
    const { data: brand } = await supabase
      .from("brands")
      .select("id")
      .eq("id", brandId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum 25 MB limit." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_PREFIXES.some((p) => file.type.startsWith(p))) {
      return NextResponse.json(
        { error: "Only image, video, and audio files are allowed." },
        { status: 400 }
      );
    }

    await ensureBucketExists();

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `${user.id}/${brandId}/${Date.now()}-${safeName}`;
    const arrayBuffer = await file.arrayBuffer();

    const admin = createServiceRoleClient();
    const { error: uploadErr } = await admin.storage
      .from(BUCKET_NAME)
      .upload(objectPath, arrayBuffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    }

    const { data: publicUrlData } = admin.storage
      .from(BUCKET_NAME)
      .getPublicUrl(objectPath);

    const { data: saved, error: dbErr } = await supabase
      .from("media_assets")
      .insert({
        owner_id: user.id,
        brand_id: brandId,
        asset_type: assetType,
        folder,
        file_name: file.name,
        file_url: publicUrlData.publicUrl,
        mime_type: file.type,
        file_size_bytes: file.size,
        tags,
        notes,
      })
      .select()
      .single();

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({ asset: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Media upload failed" },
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

    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const { error } = await supabase
      .from("media_assets")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete media" },
      { status: 500 }
    );
  }
}
