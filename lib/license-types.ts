export type DbLicenseType = "NON_EXCLUSIVE" | "EXCLUSIVE";

export interface LicenseTemplateData {
  id: string;
  licenseType: DbLicenseType;
  name: string;
  subtitle: string;
  usageTerms: string[];
  agreementUrl: string | null;
  agreementFileName: string | null;
  updatedAt: string;
}

export const DEFAULT_LICENSE_TEMPLATES: Record<
  DbLicenseType,
  Omit<LicenseTemplateData, "id" | "updatedAt" | "agreementUrl" | "agreementFileName">
> = {
  NON_EXCLUSIVE: {
    licenseType: "NON_EXCLUSIVE",
    name: "Non-Exclusive License",
    subtitle: "WAV & MP3",
    usageTerms: [
      "Untagged WAV & MP3 master files",
      "Beat remains listed for other buyers",
      "Up to 50,000 audio streams",
      "Credit producer as Prod. BlingsBeats",
    ],
  },
  EXCLUSIVE: {
    licenseType: "EXCLUSIVE",
    name: "Exclusive License",
    subtitle: "STEMS, WAV & MP3",
    usageTerms: [
      "Trackout stems (.ZIP), WAV & MP3 master files",
      "Unlimited streaming & commercial distribution",
      "Beat removed from storefront immediately after purchase",
      "Sole ownership rights transferred",
    ],
  },
};
