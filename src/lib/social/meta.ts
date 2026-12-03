import type { LoginMethod } from "@/types/social";

const GRAPH_VERSION = process.env.META_GRAPH_API_VERSION || "v22.0";

export const FACEBOOK_LOGIN_SCOPES = [
  "instagram_basic",
  "instagram_manage_insights",
  "instagram_manage_comments",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
];

export const INSTAGRAM_LOGIN_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_insights",
  "instagram_business_manage_comments",
  "instagram_business_content_publish",
];

export function isMetaConfigured(): boolean {
  return Boolean(
    process.env.META_APP_ID &&
      process.env.META_APP_SECRET &&
      process.env.META_REDIRECT_URI
  );
}

export function buildMetaAuthUrl(params: {
  method: LoginMethod;
  state: string;
}): string {
  const appId = process.env.META_APP_ID;
  const redirectUri = process.env.META_REDIRECT_URI;

  if (!appId || !redirectUri) {
    throw new Error(
      "META_APP_ID and META_REDIRECT_URI must be configured in environment variables."
    );
  }

  if (params.method === "instagram_login") {
    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.searchParams.set("client_id", appId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", INSTAGRAM_LOGIN_SCOPES.join(","));
    url.searchParams.set("state", params.state);
    return url.toString();
  }

  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", FACEBOOK_LOGIN_SCOPES.join(","));
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeMetaCodeForToken(params: {
  code: string;
  method: LoginMethod;
}): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const appId = process.env.META_APP_ID!;
  const appSecret = process.env.META_APP_SECRET!;
  const redirectUri = process.env.META_REDIRECT_URI!;

  if (params.method === "instagram_login") {
    const form = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code: params.code,
    });
    const shortResp = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      body: form,
    });
    const shortJson = await shortResp.json();
    if (!shortResp.ok || !shortJson.access_token) {
      throw new Error(
        shortJson.error_message || "Failed to exchange Instagram OAuth code."
      );
    }

    // Exchange for 60-day long-lived Instagram token
    const llUrl = new URL("https://graph.instagram.com/access_token");
    llUrl.searchParams.set("grant_type", "ig_exchange_token");
    llUrl.searchParams.set("client_secret", appSecret);
    llUrl.searchParams.set("access_token", shortJson.access_token);
    const llResp = await fetch(llUrl.toString());
    const llJson = await llResp.json();
    if (llResp.ok && llJson.access_token) {
      return {
        accessToken: llJson.access_token,
        expiresInSeconds: Number(llJson.expires_in || 5184000),
      };
    }
    return {
      accessToken: shortJson.access_token,
      expiresInSeconds: 3600,
    };
  }

  // Facebook Login -> short-lived -> 60-day long-lived user token
  const tokenUrl = new URL(
    `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`
  );
  tokenUrl.searchParams.set("client_id", appId);
  tokenUrl.searchParams.set("client_secret", appSecret);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("code", params.code);

  const shortResp = await fetch(tokenUrl.toString());
  const shortJson = await shortResp.json();
  if (!shortResp.ok || !shortJson.access_token) {
    throw new Error(
      shortJson.error?.message || "Failed to exchange Facebook OAuth code."
    );
  }

  const llUrl = new URL(
    `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`
  );
  llUrl.searchParams.set("grant_type", "fb_exchange_token");
  llUrl.searchParams.set("client_id", appId);
  llUrl.searchParams.set("client_secret", appSecret);
  llUrl.searchParams.set("fb_exchange_token", shortJson.access_token);

  const llResp = await fetch(llUrl.toString());
  const llJson = await llResp.json();

  return {
    accessToken: llJson.access_token || shortJson.access_token,
    expiresInSeconds: Number(llJson.expires_in || shortJson.expires_in || 5184000),
  };
}

export async function fetchMetaConnectedProfiles(params: {
  accessToken: string;
  method: LoginMethod;
}): Promise<{
  instagram?: {
    id: string;
    username: string;
    name: string;
    accountType: string;
    followersCount: number | null;
    mediaCount: number | null;
    profilePictureUrl: string | null;
  };
  facebookPage?: {
    id: string;
    name: string;
    pageAccessToken?: string;
    followersCount: number | null;
  };
}> {
  if (params.method === "instagram_login") {
    const resp = await fetch(
      `https://graph.instagram.com/${GRAPH_VERSION}/me?fields=user_id,username,name,account_type,profile_picture_url,followers_count,media_count&access_token=${encodeURIComponent(
        params.accessToken
      )}`
    );
    const json = await resp.json();
    if (!resp.ok || json.error) {
      throw new Error(
        json.error?.message || "Failed to fetch Instagram account profile."
      );
    }
    return {
      instagram: {
        id: String(json.user_id || json.id || ""),
        username: String(json.username || ""),
        name: String(json.name || json.username || ""),
        accountType: String(json.account_type || "PROFESSIONAL"),
        followersCount:
          typeof json.followers_count === "number" ? json.followers_count : null,
        mediaCount: typeof json.media_count === "number" ? json.media_count : null,
        profilePictureUrl: json.profile_picture_url || null,
      },
    };
  }

  // Facebook Login: inspect user's pages and linked instagram_business_account
  const pagesResp = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,access_token,followers_count,instagram_business_account{id,username,name,profile_picture_url,followers_count,media_count}&access_token=${encodeURIComponent(
      params.accessToken
    )}`
  );
  const pagesJson = await pagesResp.json();
  if (!pagesResp.ok || pagesJson.error) {
    throw new Error(
      pagesJson.error?.message || "Failed to fetch Facebook Pages."
    );
  }

  const pages = Array.isArray(pagesJson.data) ? pagesJson.data : [];
  const primaryPage =
    pages.find((p: { instagram_business_account?: unknown }) => p.instagram_business_account) ||
    pages[0];

  if (!primaryPage) {
    throw new Error(
      "No Facebook Page found. Link your Instagram Professional account to a Facebook Page or use Instagram Login."
    );
  }

  const result: Awaited<ReturnType<typeof fetchMetaConnectedProfiles>> = {
    facebookPage: {
      id: String(primaryPage.id),
      name: String(primaryPage.name || ""),
      pageAccessToken: primaryPage.access_token,
      followersCount:
        typeof primaryPage.followers_count === "number"
          ? primaryPage.followers_count
          : null,
    },
  };

  if (primaryPage.instagram_business_account) {
    const ig = primaryPage.instagram_business_account;
    result.instagram = {
      id: String(ig.id),
      username: String(ig.username || ""),
      name: String(ig.name || ig.username || ""),
      accountType: "BUSINESS",
      followersCount:
        typeof ig.followers_count === "number" ? ig.followers_count : null,
      mediaCount: typeof ig.media_count === "number" ? ig.media_count : null,
      profilePictureUrl: ig.profile_picture_url || null,
    };
  }

  return result;
}

export async function fetchInstagramMediaAndInsights(params: {
  igUserId: string;
  accessToken: string;
  method: LoginMethod;
}): Promise<{
  media: Array<{
    id: string;
    caption: string;
    media_type: string;
    media_product_type: string | null;
    permalink: string | null;
    thumbnail_url: string | null;
    timestamp: string | null;
    like_count: number | null;
    comments_count: number | null;
    reach: number | null;
    views: number | null;
    shares: number | null;
    saves: number | null;
  }>;
  accountInsights: {
    reach: number | null;
    views: number | null;
    profile_views: number | null;
    website_clicks: number | null;
  };
}> {
  const baseHost =
    params.method === "instagram_login"
      ? "https://graph.instagram.com"
      : "https://graph.facebook.com";

  const mediaResp = await fetch(
    `${baseHost}/${GRAPH_VERSION}/${params.igUserId}/media?fields=id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count&limit=25&access_token=${encodeURIComponent(
      params.accessToken
    )}`
  );
  const mediaJson = await mediaResp.json();
  if (!mediaResp.ok || mediaJson.error) {
    throw new Error(
      mediaJson.error?.message || "Failed to fetch Instagram media."
    );
  }

  const rawMedia = Array.isArray(mediaJson.data) ? mediaJson.data : [];
  const media = [];

  for (const item of rawMedia) {
    let reach: number | null = null;
    let views: number | null = null;
    let shares: number | null = null;
    let saves: number | null = null;

    try {
      const insResp = await fetch(
        `${baseHost}/${GRAPH_VERSION}/${item.id}/insights?metric=reach,saved,shares,views&access_token=${encodeURIComponent(
          params.accessToken
        )}`
      );
      if (insResp.ok) {
        const insJson = await insResp.json();
        const rows = Array.isArray(insJson.data) ? insJson.data : [];
        for (const r of rows) {
          const val = r?.values?.[0]?.value;
          if (typeof val !== "number") continue;
          if (r.name === "reach") reach = val;
          if (r.name === "views") views = val;
          if (r.name === "shares") shares = val;
          if (r.name === "saved") saves = val;
        }
      }
    } catch {
      // Insights can be unavailable for older/story items; keep null honestly
    }

    media.push({
      id: String(item.id),
      caption: String(item.caption || ""),
      media_type: String(item.media_type || "IMAGE"),
      media_product_type: item.media_product_type || null,
      permalink: item.permalink || null,
      thumbnail_url: item.thumbnail_url || item.media_url || null,
      timestamp: item.timestamp || null,
      like_count: typeof item.like_count === "number" ? item.like_count : null,
      comments_count:
        typeof item.comments_count === "number" ? item.comments_count : null,
      reach,
      views,
      shares,
      saves,
    });
  }

  let accReach: number | null = null;
  let accViews: number | null = null;
  let profileViews: number | null = null;
  let websiteClicks: number | null = null;

  try {
    const accResp = await fetch(
      `${baseHost}/${GRAPH_VERSION}/${params.igUserId}/insights?metric=reach,profile_views,website_clicks&period=day&access_token=${encodeURIComponent(
        params.accessToken
      )}`
    );
    if (accResp.ok) {
      const accJson = await accResp.json();
      const rows = Array.isArray(accJson.data) ? accJson.data : [];
      for (const r of rows) {
        const val = r?.values?.[r.values.length - 1]?.value;
        if (typeof val !== "number") continue;
        if (r.name === "reach") accReach = val;
        if (r.name === "views") accViews = val;
        if (r.name === "profile_views") profileViews = val;
        if (r.name === "website_clicks") websiteClicks = val;
      }
    }
  } catch {
    // Keep null if metric unsupported for account
  }

  return {
    media,
    accountInsights: {
      reach: accReach,
      views: accViews,
      profile_views: profileViews,
      website_clicks: websiteClicks,
    },
  };
}

