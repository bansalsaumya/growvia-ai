import { GoogleGenerativeAI } from "@google/generative-ai";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export type AIProviderName = "gemini" | "anthropic";

export interface AIGenerateOptions {
  provider: AIProviderName;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  maxRetries?: number;
}

export interface AIResult<T> {
  data: T;
  provider: AIProviderName;
  model: string;
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  maxTokens: number
): Promise<{ text: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment.");
  }

  const candidates = process.env.GEMINI_MODEL
    ? [process.env.GEMINI_MODEL]
    : ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

  const genAI = new GoogleGenerativeAI(apiKey);
  let lastErr: Error | null = null;

  for (const modelName of candidates) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemPrompt,
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
        },
      });

      const result = await model.generateContent(userPrompt);
      const text = result.response.text();
      if (!text) {
        throw new Error("Gemini returned an empty response.");
      }
      return { text, model: modelName };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastErr ?? new Error("Gemini API call failed.");
}

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  maxTokens: number
): Promise<{ text: string; model: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured in environment.");
  }

  const modelName = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022";
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: modelName,
    max_tokens: maxTokens,
    temperature,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text" || !textBlock.text) {
    throw new Error("Anthropic Claude returned an empty response.");
  }
  return { text: textBlock.text, model: modelName };
}

export async function generateAIText(
  options: AIGenerateOptions
): Promise<AIResult<string>> {
  const {
    provider,
    systemPrompt,
    userPrompt,
    temperature = 0.4,
    maxTokens = 1500,
    maxRetries = 2,
  } = options;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res =
        provider === "anthropic"
          ? await callAnthropic(systemPrompt, userPrompt, temperature, maxTokens)
          : await callGemini(systemPrompt, userPrompt, temperature, maxTokens);

      return {
        data: res.text.trim(),
        provider,
        model: res.model,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error("AI generation failed.");
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("AI response did not contain valid JSON.");
  }
}

export async function generateAIJson<T>(
  options: AIGenerateOptions,
  schema: z.ZodType<T>
): Promise<AIResult<T>> {
  const maxRetries = options.maxRetries ?? 2;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await generateAIText({
        ...options,
        maxRetries: 0,
        userPrompt: `${options.userPrompt}\n\nRespond ONLY with valid JSON matching the requested schema. No markdown fences or extra commentary.`,
      });

      const parsedJson = extractJsonObject(res.data);
      const validated = schema.parse(parsedJson);
      return {
        data: validated,
        provider: res.provider,
        model: res.model,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  throw new Error(
    `AI structured response validation failed after retries: ${lastError?.message ?? "Unknown error"}`
  );
}

