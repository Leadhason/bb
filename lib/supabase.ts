import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://mock-supabase-project.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "mock_anon_key";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Public client for anonymous browser operations (e.g. streaming watermarked previews)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client for secure server-side operations (e.g. generating 48hr signed download links)
export const supabaseAdmin = supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

const ZIP_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "multipart/x-zip",
]);

export function isZipFile(file: File): boolean {
  const hasZipExtension = file.name.toLowerCase().endsWith(".zip");
  if (!hasZipExtension) return false;
  // Some browsers/OSes report an empty type or application/octet-stream for .zip files
  return !file.type || ZIP_MIME_TYPES.has(file.type) || file.type === "application/octet-stream";
}

export function isPdfFile(file: File): boolean {
  const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
  if (!hasPdfExtension) return false;
  return !file.type || file.type === "application/pdf" || file.type === "application/octet-stream";
}

export function isMp3File(file: File): boolean {
  const hasMp3Extension = file.name.toLowerCase().endsWith(".mp3");
  if (!hasMp3Extension) return false;
  return (
    !file.type ||
    file.type === "audio/mpeg" ||
    file.type === "audio/mp3" ||
    file.type === "application/octet-stream"
  );
}

export async function uploadStorageFile(
  bucket: string,
  file: File,
  isPublic: boolean
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "");
  const path = `${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file);
  if (error) {
    throw new Error(`${bucket} upload failed: ${error.message}`);
  }
  if (!isPublic) {
    return path;
  }
  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(path);
  return publicUrl;
}

export function extractStorageKey(urlOrPath: string, bucket: string): string {
  let fileKey = urlOrPath;
  const marker = `/${bucket}/`;
  if (fileKey.includes(marker)) {
    fileKey = fileKey.split(marker).pop() || fileKey;
  } else if (fileKey.includes("/")) {
    fileKey = fileKey.split("/").pop() || fileKey;
  }
  if (fileKey.includes("?")) {
    fileKey = fileKey.split("?")[0];
  }
  return fileKey;
}
