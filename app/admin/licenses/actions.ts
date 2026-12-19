"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { requireProducer } from "@/lib/auth";
import { extractStorageKey, supabaseAdmin } from "@/lib/supabase";
import type { DbLicenseType, LicenseTemplateData } from "@/lib/licenses";

export async function updateLicenseTemplateAction(
  licenseType: DbLicenseType,
  input: {
    name: string;
    subtitle: string;
    usageTerms: string[];
    agreementUrl?: string | null;
    agreementFileName?: string | null;
  }
): Promise<{ success: boolean; template?: LicenseTemplateData; error?: string }> {
  const authResult = await requireProducer();
  if (!authResult.success) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const cleanedName = input.name.trim();
    const cleanedSubtitle = input.subtitle.trim();
    const cleanedTerms = input.usageTerms.map((t) => t.trim()).filter(Boolean);

    if (!cleanedName) {
      return { success: false, error: "Display name is required." };
    }

    const updated = await prisma.licenseTemplate.upsert({
      where: { licenseType },
      update: {
        name: cleanedName,
        subtitle: cleanedSubtitle,
        usageTerms: cleanedTerms,
        ...(input.agreementUrl !== undefined ? { agreementUrl: input.agreementUrl } : {}),
        ...(input.agreementFileName !== undefined
          ? { agreementFileName: input.agreementFileName }
          : {}),
      },
      create: {
        licenseType,
        name: cleanedName,
        subtitle: cleanedSubtitle,
        usageTerms: cleanedTerms,
        agreementUrl: input.agreementUrl ?? null,
        agreementFileName: input.agreementFileName ?? null,
      },
    });

    revalidatePath("/admin/licenses");
    revalidatePath("/licensing");
    revalidatePath("/");

    return {
      success: true,
      template: {
        id: updated.id,
        licenseType: updated.licenseType,
        name: updated.name,
        subtitle: updated.subtitle,
        usageTerms: updated.usageTerms,
        agreementUrl: updated.agreementUrl,
        agreementFileName: updated.agreementFileName,
        updatedAt: updated.updatedAt.toISOString(),
      },
    };
  } catch (error) {
    console.error("Error updating license template:", error);
    return { success: false, error: "Failed to save license template." };
  }
}

export async function getAgreementPreviewUrlAction(
  agreementUrl: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  const authResult = await requireProducer();
  if (!authResult.success) {
    return { success: false, error: "Unauthorized" };
  }

  if (!supabaseAdmin) {
    return {
      success: false,
      error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
    };
  }

  try {
    const fileKey = extractStorageKey(agreementUrl, "license-agreements");
    const { data, error } = await supabaseAdmin.storage
      .from("license-agreements")
      .createSignedUrl(fileKey, 300);

    if (error || !data?.signedUrl) {
      return { success: false, error: "Could not locate agreement PDF in storage." };
    }

    return { success: true, url: data.signedUrl };
  } catch (error) {
    console.error("Error generating agreement preview URL:", error);
    return { success: false, error: "Failed to generate preview URL." };
  }
}
