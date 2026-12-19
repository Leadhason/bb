"use client";

import React, { useState } from "react";
import { FileText, Upload, X, Eye, Save, Loader2, Lock } from "lucide-react";
import type { LicenseTemplateData } from "@/lib/license-types";
import { isPdfFile, uploadStorageFile } from "@/lib/supabase";
import { useStore } from "@/context/StoreContext";
import { getAgreementPreviewUrlAction, updateLicenseTemplateAction } from "./actions";

interface LicenseCardEditorProps {
  initialTemplate: LicenseTemplateData;
}

function LicenseCardEditor({ initialTemplate }: LicenseCardEditorProps) {
  const { showToast } = useStore();
  const [name, setName] = useState(initialTemplate.name);
  const [subtitle, setSubtitle] = useState(initialTemplate.subtitle);
  const [termsText, setTermsText] = useState(initialTemplate.usageTerms.join("\n"));
  const [agreementUrl, setAgreementUrl] = useState<string | null>(initialTemplate.agreementUrl);
  const [agreementFileName, setAgreementFileName] = useState<string | null>(
    initialTemplate.agreementFileName
  );
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const isExclusive = initialTemplate.licenseType === "EXCLUSIVE";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isPdfFile(file)) {
      showToast("Please select a valid .pdf agreement file.", "error");
      e.target.value = "";
      return;
    }
    setPendingPdf(file);
  };

  const handleRemovePdf = () => {
    setPendingPdf(null);
    setAgreementUrl(null);
    setAgreementFileName(null);
  };

  const handlePreview = async () => {
    if (!agreementUrl) return;
    setPreviewing(true);
    try {
      const res = await getAgreementPreviewUrlAction(agreementUrl);
      if (res.success && res.url) {
        window.open(res.url, "_blank", "noopener,noreferrer");
      } else {
        showToast(res.error || "Could not open agreement PDF.", "error");
      }
    } finally {
      setPreviewing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      let nextUrl = agreementUrl;
      let nextFileName = agreementFileName;

      if (pendingPdf) {
        showToast("Uploading agreement PDF to Supabase...", "neutral");
        nextUrl = await uploadStorageFile("license-agreements", pendingPdf, false);
        nextFileName = pendingPdf.name;
      }

      const usageTerms = termsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const res = await updateLicenseTemplateAction(initialTemplate.licenseType, {
        name,
        subtitle,
        usageTerms,
        agreementUrl: nextUrl,
        agreementFileName: nextFileName,
      });

      if (!res.success) {
        throw new Error(res.error || "Failed to save license template.");
      }

      setAgreementUrl(res.template?.agreementUrl ?? null);
      setAgreementFileName(res.template?.agreementFileName ?? null);
      setPendingPdf(null);
      showToast(`${name} saved and synced with storefront.`, "success");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save license template.";
      showToast(message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-bg-surface border border-border-default rounded-xl p-6 space-y-5 flex flex-col justify-between"
    >
      <div className="space-y-5">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <span
              className={`badge mb-2 uppercase font-mono text-[10px] ${
                isExclusive ? "badge-neutral" : "badge-success"
              }`}
            >
              {isExclusive ? "Exclusive" : "Non-Exclusive"}
            </span>
            <h2 className="font-syne font-semibold text-lg text-text-primary">{name || initialTemplate.name}</h2>
            <p className="text-xs text-text-muted mt-0.5">
              {isExclusive
                ? "Auto-unpublishes beat on sale · Delivers WAV, clean MP3, stems ZIP & PDF"
                : "Beat stays listed after sale · Delivers WAV, clean MP3 & PDF"}
            </p>
          </div>
          {(pendingPdf || agreementUrl) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono uppercase bg-badge-success-bg text-badge-success-text shrink-0">
              <Lock className="w-3 h-3" />
              {pendingPdf ? "PDF Staged" : "PDF Attached"}
            </span>
          )}
        </div>

        {/* Display Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="input h-10"
              placeholder={isExclusive ? "Exclusive License" : "Non-Exclusive License"}
            />
          </div>
          <div>
            <label className="label">Included Files Subtitle</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              required
              className="input h-10 font-mono text-xs"
              placeholder={isExclusive ? "STEMS, WAV & MP3" : "WAV & MP3"}
            />
          </div>
        </div>

        {/* Usage Terms */}
        <div>
          <label className="label">Usage Terms (one bullet per line)</label>
          <textarea
            value={termsText}
            onChange={(e) => setTermsText(e.target.value)}
            rows={5}
            className="input min-h-[120px] resize-y text-xs leading-relaxed"
            placeholder="Enter one term per line..."
          />
          <p className="text-[11px] text-text-muted mt-1">
            Shown inside the collapsible &ldquo;Show usage terms&rdquo; accordion and on /licensing.
          </p>
        </div>

        {/* Agreement PDF Upload */}
        <div className="space-y-2">
          <label className="label">License Agreement PDF (Private)</label>
          {pendingPdf ? (
            <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-syne text-sm font-medium text-text-primary truncate">
                    {pendingPdf.name}
                  </p>
                  <p className="font-mono text-[11px] text-text-muted">
                    {(pendingPdf.size / 1024).toFixed(1)} KB · Ready to upload
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRemovePdf}
                className="btn-icon text-text-muted hover:text-badge-danger-text"
                aria-label="Remove staged PDF"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : agreementUrl ? (
            <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-xs text-text-primary truncate">
                    {agreementFileName || agreementUrl.split("/").pop()}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    Attached automatically to receipt emails on verified purchase
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePreview}
                  disabled={previewing}
                  className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1.5"
                >
                  {previewing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  Preview
                </button>
                <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                  Replace
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleRemovePdf}
                  className="btn-danger text-xs"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div className="relative border border-dashed border-border-strong rounded-lg p-6 flex flex-col items-center justify-center hover:border-border-focus transition-colors cursor-pointer bg-bg-elevated/10">
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="absolute inset-0 opacity-0 cursor-pointer z-10"
              />
              <Upload className="w-6 h-6 text-text-muted mb-2" />
              <span className="font-syne text-xs text-text-secondary font-medium">
                Upload Agreement PDF
              </span>
              <span className="font-mono text-[10px] text-text-muted mt-1 uppercase">
                PDF only · Sent on verified purchase
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Save Button */}
      <div className="border-t border-border-subtle pt-4 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="btn-primary h-10 px-5 text-xs uppercase font-syne font-medium flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              Save {isExclusive ? "Exclusive" : "Non-Exclusive"}
            </>
          )}
        </button>
      </div>
    </form>
  );
}

export default function LicenseManager({
  initialTemplates,
}: {
  initialTemplates: LicenseTemplateData[];
}) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {initialTemplates.map((template) => (
        <LicenseCardEditor key={template.licenseType} initialTemplate={template} />
      ))}
    </div>
  );
}
