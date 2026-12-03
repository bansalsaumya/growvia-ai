import { createServiceRoleClient } from "@/lib/supabase/server";
import { decryptToken } from "@/lib/social/crypto";
import type { ContentDraft, LoginMethod, SocialPlatform } from "@/types/social";

const GRAPH_VERSION = process.env.META_GRAPH_API_VERSION || "v22.0";

export async function publishDraftToMeta(params: {
  ownerId: string;
  brandId: string;
  draft: ContentDraft;
  platform: SocialPlatform;
}): Promise<{ externalPostId: string; publishedUrl: string | null }> {
  const { ownerId, brandId, draft, platform } = params;

  if (
    draft.approval_status !== "approved" &&
    draft.approval_status !== "scheduled"
  ) {
    throw new Error(
      "Safety block: Unapproved content cannot be published automatically."
    );
  }

  const admin = createServiceRoleClient();
  const { data: account } = await admin
    .from("social_accounts")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("brand_id", brandId)
    .eq("platform", platform)
    .eq("connection_status", "connected")
    .maybeSingle();

  if (!account) {
    throw new Error(
      `No connected ${platform} account found for this brand. Connect it in Connected Accounts first.`
    );
  }

  const { data: cred } = await admin
    .from("social_account_credentials")
    .select("access_token_encrypted")
    .eq("social_account_id", account.id)
    .single();

  if (!cred?.access_token_encrypted) {
    throw new Error("OAuth credentials missing. Please reauthorize in Connected Accounts.");
  }

  const accessToken = decryptToken(cred.access_token_encrypted);
  const fullCaption = [
    draft.caption,
    (draft.hashtags ?? [])
      .map((h) => (h.startsWith("#") ? h : `#${h}`))
      .join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");

  if (platform === "facebook") {
    const mediaUrl = draft.media_urls?.[0];
    const endpoint = mediaUrl
      ? `https://graph.facebook.com/${GRAPH_VERSION}/${account.account_id}/photos`
      : `https://graph.facebook.com/${GRAPH_VERSION}/${account.account_id}/feed`;

    const payload: Record<string, string> = {
      access_token: accessToken,
      ...(mediaUrl
        ? { url: mediaUrl, caption: fullCaption }
        : { message: fullCaption }),
    };

    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await resp.json();
    if (!resp.ok || json.error) {
      throw new Error(json.error?.message || "Facebook publishing failed.");
    }
    const postId = String(json.post_id || json.id || "");
    return {
      externalPostId: postId,
      publishedUrl: postId ? `https://www.facebook.com/${postId}` : null,
    };
  }

  // Instagram Graph API publishing
  const method = (account.login_method || "facebook_login") as LoginMethod;
  const host =
    method === "instagram_login"
      ? "https://graph.instagram.com"
      : "https://graph.facebook.com";

  const mediaUrls = draft.media_urls ?? [];
  if (mediaUrls.length === 0) {
    throw new Error(
      "Instagram publishing requires at least one public image or video URL."
    );
  }

  let creationId = "";
  if (draft.format === "carousel" && mediaUrls.length > 1) {
    const childIds: string[] = [];
    for (const url of mediaUrls.slice(0, 10)) {
      const childResp = await fetch(`${host}/${GRAPH_VERSION}/${account.account_id}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: url,
          is_carousel_item: true,
          access_token: accessToken,
        }),
      });
      const childJson = await childResp.json();
      if (!childResp.ok || !childJson.id) {
        throw new Error(
          childJson.error?.message || "Failed to create carousel item."
        );
      }
      childIds.push(childJson.id);
    }

    const parentResp = await fetch(`${host}/${GRAPH_VERSION}/${account.account_id}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        media_type: "CAROUSEL",
        children: childIds.join(","),
        caption: fullCaption,
        access_token: accessToken,
      }),
    });
    const parentJson = await parentResp.json();
    if (!parentResp.ok || !parentJson.id) {
      throw new Error(
        parentJson.error?.message || "Failed to create carousel container."
      );
    }
    creationId = parentJson.id;
  } else {
    const containerBody: Record<string, string> =
      draft.format === "reel"
        ? {
            media_type: "REELS",
            video_url: mediaUrls[0],
            caption: fullCaption,
            access_token: accessToken,
          }
        : {
            image_url: mediaUrls[0],
            caption: fullCaption,
            access_token: accessToken,
          };

    const cResp = await fetch(`${host}/${GRAPH_VERSION}/${account.account_id}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(containerBody),
    });
    const cJson = await cResp.json();
    if (!cResp.ok || !cJson.id) {
      throw new Error(
        cJson.error?.message || "Failed to create Instagram media container."
      );
    }
    creationId = cJson.id;
  }

  const pubResp = await fetch(
    `${host}/${GRAPH_VERSION}/${account.account_id}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: creationId,
        access_token: accessToken,
      }),
    }
  );
  const pubJson = await pubResp.json();
  if (!pubResp.ok || !pubJson.id) {
    throw new Error(
      pubJson.error?.message || "Failed to publish Instagram media."
    );
  }

  return {
    externalPostId: String(pubJson.id),
    publishedUrl: account.username
      ? `https://www.instagram.com/${account.username}/`
      : null,
  };
}
