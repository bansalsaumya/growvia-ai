import { createClient } from "@/lib/supabase/server";
import { DEFAULT_APP_SETTINGS } from "@/lib/constants";

export type AppSettings = typeof DEFAULT_APP_SETTINGS;

export async function getUserSettings(ownerId: string): Promise<AppSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .select("setting_key, setting_value")
    .eq("owner_id", ownerId);

  if (error || !data) {
    return { ...DEFAULT_APP_SETTINGS };
  }

  const merged: Record<string, unknown> = { ...DEFAULT_APP_SETTINGS };
  for (const row of data) {
    if (row.setting_key in merged) {
      merged[row.setting_key] = row.setting_value;
    }
  }
  return merged as AppSettings;
}

export async function saveUserSettings(
  ownerId: string,
  partial: Partial<AppSettings>
): Promise<AppSettings> {
  const supabase = await createClient();
  const entries = Object.entries(partial).filter(
    ([key]) => key in DEFAULT_APP_SETTINGS
  );

  for (const [key, value] of entries) {
    const { error } = await supabase.from("settings").upsert(
      {
        owner_id: ownerId,
        setting_key: key,
        setting_value: value,
      },
      { onConflict: "owner_id,setting_key" }
    );
    if (error) {
      throw new Error(`Failed to save setting "${key}": ${error.message}`);
    }
  }

  return getUserSettings(ownerId);
}

