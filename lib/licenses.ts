import prisma from "@/lib/prisma";
import { extractStorageKey, supabaseAdmin } from "@/lib/supabase";
import {
  DEFAULT_LICENSE_TEMPLATES,
  type DbLicenseType,
  type LicenseTemplateData,
} from "@/lib/license-types";

export { DEFAULT_LICENSE_TEMPLATES, type DbLicenseType, type LicenseTemplateData };

export async function getLicenseTemplates(): Promise<LicenseTemplateData[]> {
  const existing = await prisma.licenseTemplate.findMany();
  const byType = new Map<DbLicenseType, (typeof existing)[number]>();
  for (const row of existing) {
    byType.set(row.licenseType, row);
  }

  const results: LicenseTemplateData[] = [];
  for (const type of ["NON_EXCLUSIVE", "EXCLUSIVE"] as DbLicenseType[]) {
    let row = byType.get(type);
    if (!row) {
      const defaults = DEFAULT_LICENSE_TEMPLATES[type];
      row = await prisma.licenseTemplate.create({
        data: {
          licenseType: defaults.licenseType,
          name: defaults.name,
          subtitle: defaults.subtitle,
          usageTerms: defaults.usageTerms,
        },
      });
    }
    results.push({
      id: row.id,
      licenseType: row.licenseType,
      name: row.name,
      subtitle: row.subtitle,
      usageTerms: row.usageTerms,
      agreementUrl: row.agreementUrl,
      agreementFileName: row.agreementFileName,
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  return results;
}

export async function getLicenseTemplateByType(
  licenseType: DbLicenseType
): Promise<LicenseTemplateData | null> {
  const row = await prisma.licenseTemplate.findUnique({
    where: { licenseType },
  });
  if (!row) return null;
  return {
    id: row.id,
    licenseType: row.licenseType,
    name: row.name,
    subtitle: row.subtitle,
    usageTerms: row.usageTerms,
    agreementUrl: row.agreementUrl,
    agreementFileName: row.agreementFileName,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Downloads the agreement PDF from Supabase private storage so it can be attached to Resend emails.
 */
export async function fetchAgreementPdfBuffer(
  agreementPath: string | null | undefined,
  beatTitle: string,
  licenseType: DbLicenseType
): Promise<{ filename: string; content: Buffer } | null> {
  if (!agreementPath || !supabaseAdmin) return null;

  try {
    const fileKey = extractStorageKey(agreementPath, "license-agreements");
    const { data, error } = await supabaseAdmin.storage
      .from("license-agreements")
      .download(fileKey);

    if (error || !data) {
      console.error("Failed to download license agreement PDF from storage:", error);
      return null;
    }

    const arrayBuffer = await data.arrayBuffer();
    const safeTitle = beatTitle.replace(/[^a-zA-Z0-9.-]/g, "_");
    const label = licenseType === "EXCLUSIVE" ? "Exclusive" : "Non-Exclusive";

    return {
      filename: `${safeTitle}_${label}_Agreement.pdf`,
      content: Buffer.from(arrayBuffer),
    };
  } catch (err) {
    console.error("Unexpected error fetching agreement PDF buffer:", err);
    return null;
  }
}
