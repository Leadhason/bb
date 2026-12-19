import React from "react";
import Link from "next/link";
import { ArrowLeft, Check, HelpCircle } from "lucide-react";
import { getLicenseTemplates } from "@/lib/licenses";

export const dynamic = "force-dynamic";

export default async function LicensingInfo() {
  const templates = await getLicenseTemplates();

  return (
    <div className="w-full max-w-[960px] mx-auto pt-6 pb-16 animate-fadeIn">
      {/* Back link */}
      <Link
        href="/"
        className="btn-ghost inline-flex items-center gap-1.5 text-[12px] text-text-muted hover:text-text-primary mb-8 pl-0"
      >
        <ArrowLeft className="w-4.5 h-4.5" />
        Back to Storefront
      </Link>

      {/* Header */}
      <div className="border-b border-border-subtle pb-6 mb-10">
        <h1 className="font-syne font-bold text-[32px] text-text-primary uppercase tracking-wider">
          Licensing Tiers
        </h1>
        <p className="font-syne text-[14px] text-text-secondary mt-1">
          Simple, plain-English agreements. Every verified purchase includes your license PDF via email.
        </p>
      </div>

      {/* Stacked / Grid License Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {templates.map((tier) => {
          const isExclusive = tier.licenseType === "EXCLUSIVE";
          return (
            <div
              key={tier.id}
              className={`bg-bg-surface border rounded-xl p-6 flex flex-col justify-between transition-all relative ${
                isExclusive
                  ? "border-2 border-text-primary shadow-md"
                  : "border-border-default hover:border-border-strong shadow-sm"
              }`}
            >
              {isExclusive && (
                <span className="absolute -top-3 left-6 bg-text-primary text-bg-base font-syne font-bold text-[9px] px-3 py-1 rounded-[var(--radius-full)] tracking-widest uppercase">
                  Sole Ownership
                </span>
              )}

              <div>
                <h2 className="font-syne font-bold text-[20px] text-text-primary leading-tight">
                  {tier.name}
                </h2>
                <p className="font-mono text-[11px] text-text-muted uppercase tracking-wider mt-1.5 mb-5">
                  {tier.subtitle}
                </p>

                <hr className="border-border-subtle mb-5" />

                <div className="flex flex-col gap-3">
                  <span className="font-mono text-[9px] text-text-muted uppercase tracking-wider block">
                    Usage terms:
                  </span>
                  {tier.usageTerms.map((term, idx) => (
                    <div key={idx} className="flex gap-2.5 items-start">
                      <Check className="w-4 h-4 text-success-text flex-shrink-0 mt-0.5" />
                      <span className="text-[12px] text-text-secondary leading-normal">
                        {term}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-8 pt-5 border-t border-border-subtle">
                <Link
                  href="/"
                  className={`w-full py-2.5 text-[12px] uppercase font-syne font-medium tracking-wider text-center block rounded-md transition-all ${
                    isExclusive ? "btn-primary" : "btn-secondary"
                  }`}
                >
                  Browse Beats
                </Link>
              </div>
            </div>
          );
        })}

        {/* Make Me An Offer Card */}
        <div className="bg-bg-surface border border-border-default hover:border-border-strong rounded-xl p-6 flex flex-col justify-between transition-all shadow-sm">
          <div>
            <h2 className="font-syne font-bold text-[20px] text-text-primary leading-tight">
              Make Me An Offer
            </h2>
            <p className="font-mono text-[11px] text-text-muted uppercase tracking-wider mt-1.5 mb-5">
              NEGOTIATE
            </p>

            <hr className="border-border-subtle mb-5" />

            <p className="text-[12px] text-text-secondary leading-relaxed">
              Looking for custom pricing, publishing splits, or a tailored agreement? Reach out directly to negotiate a deal with the producer.
            </p>
          </div>

          <div className="mt-8 pt-5 border-t border-border-subtle">
            <Link
              href="/contact"
              className="btn-primary w-full py-2.5 text-[12px] uppercase font-syne font-medium tracking-wider text-center block rounded-md transition-all"
            >
              Make An Offer
            </Link>
          </div>
        </div>
      </div>

      {/* FAQ Banner */}
      <div className="bg-bg-elevated border border-border-default rounded-xl p-6">
        <h3 className="font-syne font-semibold text-[15px] text-text-primary uppercase tracking-wide flex items-center gap-2 mb-3">
          <HelpCircle className="w-4.5 h-4.5 text-text-secondary" />
          Frequently asked contract questions
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
          <div>
            <h4 className="font-syne font-semibold text-[13px] text-text-primary mb-1">
              What happens if someone buys an Exclusive license?
            </h4>
            <p className="text-[12px] text-text-secondary leading-relaxed">
              The beat is taken down from the storefront immediately so no new licenses are issued. Any artists who already bought a Non-Exclusive license permanently retain their rights.
            </p>
          </div>
          <div>
            <h4 className="font-syne font-semibold text-[13px] text-text-primary mb-1">
              How do I receive my license agreement PDF?
            </h4>
            <p className="text-[12px] text-text-secondary leading-relaxed">
              As soon as your payment is verified, your license agreement PDF is attached directly to your receipt email and available to download from your order page and dashboard.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
