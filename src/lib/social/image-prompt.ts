import type { Brand, BrandKnowledge } from "@/types/social";

export type DesignStyle =
  | "premium"
  | "minimal"
  | "pastel"
  | "corporate"
  | "industrial"
  | "realistic";

const STYLE_INSTRUCTIONS: Record<DesignStyle, string> = {
  premium: "high-end editorial studio photography, refined luxury composition, crisp typography, generous whitespace",
  minimal: "clean minimalist layout, subtle neutral tones, uncluttered composition, sharp modern sans-serif typography",
  pastel: "soft pastel background palette, airy lighting, gentle modern aesthetic, clean readable typography",
  corporate: "structured executive B2B layout, trustworthy deep navy/slate accents, clean grid hierarchy",
  industrial: "authentic realistic manufacturing and industrial material textures, natural studio lighting, zero cartoonish elements",
  realistic: "photorealistic commercial product photography, natural shadows, real-world material fidelity",
};

export function buildBrandAwareImagePrompt(params: {
  brand: Brand;
  knowledge: BrandKnowledge | null;
  userPrompt: string;
  style: DesignStyle;
  includeLogo: boolean;
  includeWebsite: boolean;
  includeContact: boolean;
  customInstructions?: string;
  hasReferences: boolean;
  editInstruction?: string;
}): string {
  const {
    brand,
    knowledge,
    userPrompt,
    style,
    includeLogo,
    includeWebsite,
    includeContact,
    customInstructions,
    hasReferences,
    editInstruction,
  } = params;

  const lines: string[] = [];

  if (editInstruction) {
    lines.push(
      `Edit the provided image according to this instruction: ${editInstruction}.`
    );
    lines.push(
      `Keep the core brand identity and product realism intact unless asked to change it.`
    );
  } else {
    lines.push(
      `Create a complete, publication-ready social media post graphic for "${brand.business_name}".`
    );
    lines.push(`Main request: ${userPrompt}`);
  }

  lines.push(`Visual style: ${STYLE_INSTRUCTIONS[style]}.`);
  lines.push(
    `Brand palette: primary ${brand.primary_color || "#1E3A5F"}, secondary ${brand.secondary_color || "#3B82F6"}.`
  );

  if (brand.industry) lines.push(`Industry: ${brand.industry}.`);
  if (brand.products_services?.length) {
    lines.push(
      `Brand products/services context: ${brand.products_services.slice(0, 6).join(", ")}.`
    );
  }
  if (knowledge?.what_business_sells) {
    lines.push(`Brand positioning: ${knowledge.what_business_sells}`);
  }
  if (brand.content_preferences) {
    lines.push(`Visual preferences: ${brand.content_preferences}`);
  }
  if (brand.restricted_topics) {
    lines.push(`Strictly avoid: ${brand.restricted_topics}`);
  }

  if (hasReferences) {
    lines.push(
      "CRITICAL: Preserve the actual appearance, texture, and shape of the product shown in the reference image(s). Do not distort or replace the real product."
    );
  }

  const footerItems: string[] = [];
  if (includeLogo) footerItems.push(`brand name/logo "${brand.business_name}"`);
  if (includeWebsite && brand.website_url) {
    footerItems.push(`exact website "${brand.website_url}"`);
  }
  if (includeContact && brand.contact_number) {
    footerItems.push(`exact phone "${brand.contact_number}"`);
  }

  if (footerItems.length > 0) {
    lines.push(
      `Include clearly legible, accurately spelled: ${footerItems.join(", ")}.`
    );
  }

  lines.push(
    "CRITICAL ACCURACY: Never invent technical specifications, lab certifications, quality test numbers, or fake awards. Keep all rendered text short, crisp, and accurately spelled."
  );

  if (customInstructions?.trim()) {
    lines.push(`Custom instructions: ${customInstructions.trim()}`);
  }

  return lines.join("\n");
}

