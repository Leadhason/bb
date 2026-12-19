import React from "react";
import { FileText } from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb";
import { getLicenseTemplates } from "@/lib/licenses";
import LicenseManager from "./LicenseManager";

export const dynamic = "force-dynamic";

export default async function AdminLicensesPage() {
  const templates = await getLicenseTemplates();

  return (
    <div className="space-y-8">
      <Breadcrumb
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Licenses" },
        ]}
      />

      <div>
        <div className="flex items-center gap-2 mb-2">
          <FileText className="w-5 h-5 text-text-secondary" />
          <h1 className="font-syne font-bold text-3xl text-text-primary uppercase tracking-wide">
            Licenses &amp; Agreements
          </h1>
        </div>
        <p className="text-sm text-text-secondary">
          Manage usage terms and upload the agreement PDF sent automatically with each verified purchase.
        </p>
      </div>

      <LicenseManager initialTemplates={templates} />
    </div>
  );
}
