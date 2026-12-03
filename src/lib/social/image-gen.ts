/**
 * Server-only AI image generation provider layer.
 * Supports Google Gemini native image models and optional OpenAI Image API.
 * Never returns placeholder images: every failure throws an ImageGenError.
 */

export type ImageProviderName = "gemini" | "openai" | "huggingface";
export type ImageAspect = "1:1" | "4:5" | "9:16" | "16:9";

export interface ReferenceImage {
  mimeType: string;
  base64: string;
}

export interface GeneratedImage {
  mimeType: string;
  base64: string;
  provider: ImageProviderName;
  model: string;
  modelNote: string;
}

export type ImageGenErrorCode =
  | "not_configured"
  | "quota_or_billing"
  | "auth"
  | "safety_blocked"
  | "no_image_returned"
  | "provider_error";

export class ImageGenError extends Error {
  code: ImageGenErrorCode;
  httpStatus: number;
  provider: ImageProviderName;

  constructor(
    code: ImageGenErrorCode,
    message: string,
    provider: ImageProviderName,
    httpStatus = 500
  ) {
    super(message);
    this.code = code;
    this.provider = provider;
    this.httpStatus = httpStatus;
  }
}

export function getGeminiImageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
}

export function getOpenAIImageModel(): string {
  return process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
}

export function getHuggingFaceImageModel(): string {
  return process.env.HF_IMAGE_MODEL || "stabilityai/stable-diffusion-3-medium-diffusers";
}

export function getImageProviderStatus() {
  const defaultProvider: ImageProviderName =
    process.env.IMAGE_PROVIDER === "openai"
      ? "openai"
      : process.env.IMAGE_PROVIDER === "huggingface" ||
          (!process.env.OPENAI_API_KEY && Boolean(process.env.HF_API_KEY))
        ? "huggingface"
        : "gemini";

  return {
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: getGeminiImageModel(),
      billingNote:
        "Gemini image models require a Google AI Studio project with billing enabled. Free-tier image quota may be 0.",
      pricingUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    },
    openai: {
      configured: Boolean(process.env.OPENAI_API_KEY),
      model: getOpenAIImageModel(),
      billingNote: "OpenAI Image API is a paid, usage-billed API.",
      pricingUrl: "https://openai.com/api/pricing/",
    },
    huggingface: {
      configured: Boolean(process.env.HF_API_KEY),
      model: getHuggingFaceImageModel(),
      billingNote:
        "Hugging Face Inference API offers a free tier with no credit card required (rate-limited).",
      pricingUrl: "https://huggingface.co/settings/tokens",
    },
    defaultProvider,
    costPerImageUsd: process.env.IMAGE_COST_PER_IMAGE_USD
      ? Number(process.env.IMAGE_COST_PER_IMAGE_USD)
      : null,
  };
}

function classifyHttpError(
  provider: ImageProviderName,
  status: number,
  message: string
): ImageGenError {
  const lower = message.toLowerCase();
  if (status === 429 || lower.includes("quota") || lower.includes("billing")) {
    return new ImageGenError(
      "quota_or_billing",
      `${provider === "gemini" ? "Gemini" : "OpenAI"} image quota exceeded or billing not enabled: ${message}`,
      provider,
      429
    );
  }
  if (status === 401 || status === 403) {
    return new ImageGenError(
      "auth",
      `${provider} API key is invalid or lacks access to the image model: ${message}`,
      provider,
      status
    );
  }
  if (lower.includes("safety") || lower.includes("policy")) {
    return new ImageGenError("safety_blocked", message, provider, 400);
  }
  return new ImageGenError("provider_error", message, provider, status || 500);
}

async function generateWithGemini(params: {
  prompt: string;
  aspect: ImageAspect;
  references: ReferenceImage[];
}): Promise<GeneratedImage> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ImageGenError(
      "not_configured",
      "GEMINI_API_KEY is not configured on the server.",
      "gemini",
      400
    );
  }

  const model = getGeminiImageModel();
  const parts: Array<Record<string, unknown>> = [];
  for (const ref of params.references.slice(0, 4)) {
    parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.base64 } });
  }
  parts.push({ text: params.prompt });

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: params.aspect },
        },
      }),
      signal: AbortSignal.timeout(110000),
    }
  );

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw classifyHttpError(
      "gemini",
      resp.status,
      json?.error?.message || `HTTP ${resp.status}`
    );
  }

  const candidate = json?.candidates?.[0];
  const outParts: Array<{
    text?: string;
    inlineData?: { mimeType?: string; data?: string };
  }> = candidate?.content?.parts ?? [];
  const imagePart = outParts.find((p) => p.inlineData?.data);

  if (!imagePart?.inlineData?.data) {
    const finish = candidate?.finishReason || json?.promptFeedback?.blockReason;
    const text = outParts.map((p) => p.text || "").join(" ").trim();
    if (finish && /safety|block|prohibited/i.test(String(finish))) {
      throw new ImageGenError(
        "safety_blocked",
        `Gemini blocked this request (${finish}). Rephrase the prompt.`,
        "gemini",
        400
      );
    }
    throw new ImageGenError(
      "no_image_returned",
      `Gemini returned no image${finish ? ` (finishReason: ${finish})` : ""}${
        text ? `: ${text.slice(0, 200)}` : ""
      }`,
      "gemini",
      502
    );
  }

  return {
    mimeType: imagePart.inlineData.mimeType || "image/png",
    base64: imagePart.inlineData.data,
    provider: "gemini",
    model,
    modelNote: outParts.map((p) => p.text || "").join(" ").trim().slice(0, 300),
  };
}

function openAISizeFor(aspect: ImageAspect): string {
  if (aspect === "1:1") return "1024x1024";
  if (aspect === "16:9") return "1536x1024";
  return "1024x1536"; // 4:5 and 9:16 -> closest supported portrait size
}

async function generateWithOpenAI(params: {
  prompt: string;
  aspect: ImageAspect;
  references: ReferenceImage[];
}): Promise<GeneratedImage> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new ImageGenError(
      "not_configured",
      "OPENAI_API_KEY is not configured on the server.",
      "openai",
      400
    );
  }
  const model = getOpenAIImageModel();
  const size = openAISizeFor(params.aspect);

  let resp: Response;
  if (params.references.length > 0) {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", params.prompt);
    form.append("size", size);
    params.references.slice(0, 4).forEach((ref, idx) => {
      const ext = ref.mimeType.split("/")[1] || "png";
      form.append(
        "image[]",
        new Blob([Buffer.from(ref.base64, "base64")], { type: ref.mimeType }),
        `reference-${idx}.${ext}`
      );
    });
    resp = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(110000),
    });
  } else {
    resp = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model, prompt: params.prompt, size, n: 1 }),
      signal: AbortSignal.timeout(110000),
    });
  }

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw classifyHttpError(
      "openai",
      resp.status,
      json?.error?.message || `HTTP ${resp.status}`
    );
  }
  const b64 = json?.data?.[0]?.b64_json;
  if (!b64) {
    throw new ImageGenError(
      "no_image_returned",
      "OpenAI returned no image data.",
      "openai",
      502
    );
  }
  return {
    mimeType: "image/png",
    base64: b64,
    provider: "openai",
    model,
    modelNote: json?.data?.[0]?.revised_prompt || "",
  };
}

function hfDimensionsFor(aspect: ImageAspect): { width: number; height: number } {
  if (aspect === "4:5") return { width: 896, height: 1120 };
  if (aspect === "9:16") return { width: 768, height: 1344 };
  if (aspect === "16:9") return { width: 1344, height: 768 };
  return { width: 1024, height: 1024 };
}

async function generateWithHuggingFace(params: {
  prompt: string;
  aspect: ImageAspect;
}): Promise<GeneratedImage> {
  const apiKey = process.env.HF_API_KEY;
  if (!apiKey) {
    throw new ImageGenError(
      "not_configured",
      "HF_API_KEY is not configured. Create a free token at huggingface.co/settings/tokens and add HF_API_KEY in Vercel.",
      "huggingface",
      400
    );
  }

  const dims = hfDimensionsFor(params.aspect);
  const candidates = process.env.HF_IMAGE_MODEL
    ? [process.env.HF_IMAGE_MODEL]
    : ["stabilityai/stable-diffusion-3-medium-diffusers"];

  let lastErr: ImageGenError | null = null;

  for (const model of candidates) {
    const resp = await fetch(
      `https://router.huggingface.co/hf-inference/models/${model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: params.prompt,
          parameters: {
            width: dims.width,
            height: dims.height,
          },
        }),
        signal: AbortSignal.timeout(110000),
      }
    );

    const contentType = resp.headers.get("content-type") || "";
    if (!resp.ok || contentType.includes("application/json")) {
      const errJson = await resp.json().catch(() => ({}));
      const msg = errJson?.error || `Hugging Face returned HTTP ${resp.status}`;
      lastErr = classifyHttpError("huggingface", resp.status, String(msg));
      continue;
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > 0) {
      return {
        mimeType: contentType.startsWith("image/") ? contentType : "image/jpeg",
        base64: buf.toString("base64"),
        provider: "huggingface",
        model,
        modelNote: "",
      };
    }
  }

  // Fallback to fal-ai via Hugging Face Router (same HF_API_KEY)
  try {
    const falResp = await fetch(
      "https://router.huggingface.co/fal-ai/fal-ai/flux/schnell",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: params.prompt,
          image_size: { width: dims.width, height: dims.height },
          num_images: 1,
        }),
        signal: AbortSignal.timeout(110000),
      }
    );

    if (falResp.ok) {
      const falJson = await falResp.json().catch(() => null);
      const imageUrl = falJson?.images?.[0]?.url;
      if (imageUrl) {
        const imgResp = await fetch(imageUrl, { signal: AbortSignal.timeout(30000) });
        if (imgResp.ok) {
          const buf = Buffer.from(await imgResp.arrayBuffer());
          const ct = imgResp.headers.get("content-type") || "image/jpeg";
          return {
            mimeType: ct,
            base64: buf.toString("base64"),
            provider: "huggingface",
            model: "fal-ai/flux/schnell",
            modelNote: "",
          };
        }
      }
    } else {
      const errJson = await falResp.json().catch(() => ({}));
      lastErr = classifyHttpError(
        "huggingface",
        falResp.status,
        String(errJson?.error || errJson?.detail || `HTTP ${falResp.status}`)
      );
    }
  } catch (e) {
    if (!lastErr) {
      lastErr = new ImageGenError(
        "provider_error",
        e instanceof Error ? e.message : "Hugging Face request failed",
        "huggingface",
        500
      );
    }
  }

  throw (
    lastErr ??
    new ImageGenError(
      "no_image_returned",
      "Hugging Face returned no image data.",
      "huggingface",
      502
    )
  );
}

export async function generateImage(params: {
  provider: ImageProviderName;
  prompt: string;
  aspect: ImageAspect;
  references: ReferenceImage[];
}): Promise<GeneratedImage> {
  if (params.provider === "openai") return generateWithOpenAI(params);
  if (params.provider === "huggingface") return generateWithHuggingFace(params);
  return generateWithGemini(params);
}

/** Fetch a remote image (e.g. Media Library public URL) as a reference. */
export async function fetchReferenceFromUrl(url: string): Promise<ReferenceImage> {
  const resp = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) {
    throw new Error(`Could not load reference image (${resp.status}).`);
  }
  const mimeType = resp.headers.get("content-type") || "image/png";
  if (!mimeType.startsWith("image/")) {
    throw new Error("Reference file is not an image.");
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.byteLength > 8 * 1024 * 1024) {
    throw new Error("Reference image is larger than 8 MB.");
  }
  return { mimeType, base64: buf.toString("base64") };
}

