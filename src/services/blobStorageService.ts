import { supabase } from "@/integrations/supabase/client";

const BUCKET = "portfolio-images";

/**
 * Uploads an image to Supabase Storage and returns its public URL.
 * Bucket must exist and have public read + authenticated write policies.
 */
export async function uploadImage(file: File, prefix: string = ""): Promise<string> {
  const safeName = file.name.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9._-]/g, "");
  const path = `${prefix ? prefix + "/" : ""}${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    console.error("Supabase Storage upload failed:", uploadError);
    throw uploadError;
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
