"use client";

import React, { useState } from "react";
import { updateBeat } from "../actions";
import { useRouter } from "next/navigation";
import { useStore } from "../../../../context/StoreContext";
import Link from "next/link";
import { FileArchive, FileAudio, Lock, X } from "lucide-react";
import { isMp3File, isZipFile, uploadStorageFile } from "../../../../lib/supabase";

interface SerializedBeat {
  id: string;
  title: string;
  bpm: number;
  key: string;
  genre: string;
  tags: string[];
  coverUrl: string;
  mp3Url: string;
  cleanMp3Url?: string | null;
  wavUrl: string;
  stemsUrl?: string | null;
  nonExclusiveEnabled: boolean;
  nonExclusivePrice: number;
  nonExclusiveCap: number | null;
  exclusiveEnabled: boolean;
  exclusivePrice: number;
  exclusiveSold: boolean;
  published: boolean;
  createdAt: string;
}

export default function BeatEditForm({ beat }: { beat: SerializedBeat }) {
  const router = useRouter();
  const { showToast } = useStore();
  const [isLoading, setIsLoading] = useState(false);
  const [stemsFile, setStemsFile] = useState<File | null>(null);
  const [currentStemsUrl, setCurrentStemsUrl] = useState<string | null>(beat.stemsUrl || null);
  const [cleanMp3File, setCleanMp3File] = useState<File | null>(null);
  const [currentCleanMp3Url, setCurrentCleanMp3Url] = useState<string | null>(
    beat.cleanMp3Url || null
  );

  const [formData, setFormData] = useState({
    title: beat.title,
    bpm: beat.bpm.toString(),
    key: beat.key,
    genre: beat.genre,
    tags: beat.tags.join(", "),
    isGiveaway: beat.nonExclusivePrice === 0 && beat.exclusivePrice === 0,
    nonExclusiveEnabled: beat.nonExclusiveEnabled,
    nonExclusivePrice: beat.nonExclusivePrice.toString(),
    nonExclusiveCap: beat.nonExclusiveCap?.toString() || "",
    exclusiveEnabled: beat.exclusiveEnabled,
    exclusivePrice: beat.exclusivePrice.toString(),
    published: beat.published,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleToggle = (name: keyof typeof formData) => {
    if (name === "isGiveaway") {
      setFormData((prev) => ({
        ...prev,
        isGiveaway: !prev.isGiveaway,
        nonExclusivePrice: !prev.isGiveaway ? "0" : prev.nonExclusivePrice,
        exclusivePrice: !prev.isGiveaway ? "0" : prev.exclusivePrice,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [name]: !prev[name],
      }));
    }
  };

  const handleStemsFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isZipFile(file)) {
      showToast("Please select a valid .zip archive for stems.", "error");
      e.target.value = "";
      return;
    }
    setStemsFile(file);
  };

  const handleRemoveStems = () => {
    setStemsFile(null);
    setCurrentStemsUrl(null);
  };

  const handleCleanMp3FileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isMp3File(file)) {
      showToast("Please select a valid .mp3 file for the untagged MP3.", "error");
      e.target.value = "";
      return;
    }
    setCleanMp3File(file);
  };

  const handleRemoveCleanMp3 = () => {
    setCleanMp3File(null);
    setCurrentCleanMp3Url(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      let nextCleanMp3Url = currentCleanMp3Url;
      if (cleanMp3File) {
        showToast("Uploading clean MP3 to Supabase...", "success");
        nextCleanMp3Url = await uploadStorageFile("clean-mp3s", cleanMp3File, false);
      }

      let nextStemsUrl = currentStemsUrl;
      if (stemsFile) {
        showToast("Uploading stems archive to Supabase...", "success");
        nextStemsUrl = await uploadStorageFile("stems", stemsFile, false);
      }

      const result = await updateBeat(beat.id, {
        title: formData.title,
        bpm: parseInt(formData.bpm, 10),
        key: formData.key,
        genre: formData.genre,
        tags: formData.tags.split(",").map((t) => t.trim()).filter(Boolean),
        cleanMp3Url: nextCleanMp3Url,
        stemsUrl: nextStemsUrl,
        nonExclusiveEnabled: formData.isGiveaway || formData.nonExclusiveEnabled,
        nonExclusivePrice: formData.isGiveaway ? 0 : parseFloat(formData.nonExclusivePrice),
        nonExclusiveCap: formData.nonExclusiveCap ? parseInt(formData.nonExclusiveCap, 10) : null,
        exclusiveEnabled: formData.isGiveaway ? false : formData.exclusiveEnabled,
        exclusivePrice: formData.isGiveaway ? 0 : parseFloat(formData.exclusivePrice),
        published: formData.published,
      });

      if (result.success) {
        showToast("Beat updated successfully", "success");
        router.push("/admin/beats");
      } else {
        showToast(result.error || "Failed to update beat", "error");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "An error occurred";
      showToast(message, "error");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const genres = ["UK Drill", "Trap", "Hip Hop"];
  const keys = ["A Minor", "C Minor", "D# Minor", "E Minor", "F Minor", "G Minor"];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Basic Info */}
      <div className="bg-bg-surface border border-border-default rounded-xl p-6 space-y-4">
        <h2 className="font-syne font-semibold text-lg text-text-primary">Basic Information</h2>

        <div>
          <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
            Beat Title *
          </label>
          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleChange}
            required
            className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-syne text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-border-focus"
            placeholder="e.g., Ghost Town"
          />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
              BPM *
            </label>
            <input
              type="number"
              name="bpm"
              value={formData.bpm}
              onChange={handleChange}
              required
              min="60"
              max="200"
              className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-mono text-sm text-text-primary focus:outline-none focus:border-border-focus"
              placeholder="142"
            />
          </div>

          <div>
            <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
              Key *
            </label>
            <select
              name="key"
              value={formData.key}
              onChange={handleChange}
              required
              className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-syne text-sm text-text-primary focus:outline-none focus:border-border-focus"
            >
              {keys.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
              Genre *
            </label>
            <select
              name="genre"
              value={formData.genre}
              onChange={handleChange}
              required
              className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-syne text-sm text-text-primary focus:outline-none focus:border-border-focus"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
            Tags (comma-separated)
          </label>
          <input
            type="text"
            name="tags"
            value={formData.tags}
            onChange={handleChange}
            className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-syne text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-border-focus"
            placeholder="Dark, Aggressive, Melodic"
          />
        </div>
      </div>

      {/* Clean Untagged MP3 */}
      <div className="bg-bg-surface border border-border-default rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-syne font-semibold text-lg text-text-primary">Clean MP3 (Untagged)</h2>
            <p className="font-syne text-xs text-text-muted mt-1">
              Optional private untagged MP3 delivered to Non-Exclusive and Exclusive buyers.
            </p>
          </div>
          {(cleanMp3File || currentCleanMp3Url) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono uppercase bg-badge-success-bg text-badge-success-text">
              <Lock className="w-3 h-3" />
              {cleanMp3File ? "New MP3 Staged" : "Clean MP3 Attached"}
            </span>
          )}
        </div>

        {cleanMp3File ? (
          <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center flex-shrink-0">
                <FileAudio className="w-4 h-4 text-text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-syne text-sm font-medium text-text-primary truncate">{cleanMp3File.name}</p>
                <p className="font-mono text-xs text-text-muted">{(cleanMp3File.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveCleanMp3}
              className="btn-icon text-text-muted hover:text-badge-danger-text"
              title="Remove clean MP3"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : currentCleanMp3Url ? (
          <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center flex-shrink-0">
                <FileAudio className="w-4 h-4 text-text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-xs text-text-primary truncate">{currentCleanMp3Url.split("/").pop()}</p>
                <p className="font-syne text-xs text-text-muted">Private untagged MP3 stored in Supabase</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                Replace MP3
                <input
                  type="file"
                  accept=".mp3,audio/mpeg"
                  onChange={handleCleanMp3FileChange}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleRemoveCleanMp3}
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
              accept=".mp3,audio/mpeg"
              onChange={handleCleanMp3FileChange}
              className="absolute inset-0 opacity-0 cursor-pointer z-10"
            />
            <FileAudio className="w-7 h-7 text-text-muted mb-2" />
            <span className="font-syne text-xs text-text-secondary font-medium">Upload Clean MP3 (Optional)</span>
            <span className="font-mono text-[10px] text-text-muted mt-1 uppercase">MP3 only · Untagged &amp; private</span>
          </div>
        )}
      </div>

      {/* Stems Archive */}
      <div className="bg-bg-surface border border-border-default rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-syne font-semibold text-lg text-text-primary">Stems Archive (.ZIP)</h2>
            <p className="font-syne text-xs text-text-muted mt-1">
              Optional private stems archive delivered to Exclusive buyers only.
            </p>
          </div>
          {(stemsFile || currentStemsUrl) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono uppercase bg-badge-success-bg text-badge-success-text">
              <Lock className="w-3 h-3" />
              {stemsFile ? "New ZIP Staged" : "Stems Attached"}
            </span>
          )}
        </div>

        {stemsFile ? (
          <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center flex-shrink-0">
                <FileArchive className="w-4 h-4 text-text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-syne text-sm font-medium text-text-primary truncate">{stemsFile.name}</p>
                <p className="font-mono text-xs text-text-muted">{(stemsFile.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveStems}
              className="btn-icon text-text-muted hover:text-badge-danger-text"
              title="Remove stems"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : currentStemsUrl ? (
          <div className="border border-border-strong rounded-lg p-4 bg-bg-elevated/30 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-bg-elevated border border-border-strong flex items-center justify-center flex-shrink-0">
                <FileArchive className="w-4 h-4 text-text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-xs text-text-primary truncate">{currentStemsUrl.split("/").pop()}</p>
                <p className="font-syne text-xs text-text-muted">Private stems file stored in Supabase</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                Replace ZIP
                <input
                  type="file"
                  accept=".zip,application/zip,application/x-zip-compressed"
                  onChange={handleStemsFileChange}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleRemoveStems}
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
              accept=".zip,application/zip,application/x-zip-compressed"
              onChange={handleStemsFileChange}
              className="absolute inset-0 opacity-0 cursor-pointer z-10"
            />
            <FileArchive className="w-7 h-7 text-text-muted mb-2" />
            <span className="font-syne text-xs text-text-secondary font-medium">Upload Stems .ZIP (Optional)</span>
            <span className="font-mono text-[10px] text-text-muted mt-1 uppercase">ZIP archive only</span>
          </div>
        )}
      </div>

      {/* Licensing */}
      <div className="bg-bg-surface border border-border-default rounded-xl p-6 space-y-4">
        <h2 className="font-syne font-semibold text-lg text-text-primary">Licensing</h2>

        {/* Giveaway Toggle */}
        <div className="border border-border-subtle rounded-lg p-4 bg-bg-elevated bg-opacity-50">
          <div className="flex items-center justify-between">
            <div>
              <label className="font-syne font-medium text-text-primary">Free Beat (Giveaway)</label>
              <p className="font-syne text-xs text-text-muted mt-1">
                When enabled, this beat is free. Customers receive the WAV without payment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleToggle("isGiveaway")}
              className={`px-3 py-1 rounded text-xs font-mono uppercase ${
                formData.isGiveaway
                  ? "bg-badge-success-bg text-badge-success-text"
                  : "bg-badge-neutral-bg text-badge-neutral-text"
              }`}
            >
              {formData.isGiveaway ? "Enabled" : "Disabled"}
            </button>
          </div>
        </div>

        {!formData.isGiveaway && (
          <>
            {/* Non-Exclusive */}
            <div className="border border-border-subtle rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="font-syne font-medium text-text-primary">Non-Exclusive License</label>
                <button
                  type="button"
                  onClick={() => handleToggle("nonExclusiveEnabled")}
                  className={`px-3 py-1 rounded text-xs font-mono uppercase ${
                    formData.nonExclusiveEnabled
                      ? "bg-badge-success-bg text-badge-success-text"
                      : "bg-badge-neutral-bg text-badge-neutral-text"
                  }`}
                >
                  {formData.nonExclusiveEnabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              {formData.nonExclusiveEnabled && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
                      Price (USD) *
                    </label>
                    <input
                      type="number"
                      name="nonExclusivePrice"
                      value={formData.nonExclusivePrice}
                      onChange={handleChange}
                      step="0.01"
                      min="0"
                      required={formData.nonExclusiveEnabled}
                      className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-mono text-sm text-text-primary focus:outline-none focus:border-border-focus"
                      placeholder="29.99"
                    />
                  </div>

                  <div>
                    <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
                      Sales Cap (optional)
                    </label>
                    <input
                      type="number"
                      name="nonExclusiveCap"
                      value={formData.nonExclusiveCap}
                      onChange={handleChange}
                      min="0"
                      className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-mono text-sm text-text-primary focus:outline-none focus:border-border-focus"
                      placeholder="Leave blank for no limit"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Exclusive */}
            <div className="border border-border-subtle rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="font-syne font-medium text-text-primary">Exclusive License</label>
                <button
                  type="button"
                  onClick={() => handleToggle("exclusiveEnabled")}
                  className={`px-3 py-1 rounded text-xs font-mono uppercase ${
                    formData.exclusiveEnabled
                      ? "bg-badge-success-bg text-badge-success-text"
                      : "bg-badge-neutral-bg text-badge-neutral-text"
                  }`}
                >
                  {formData.exclusiveEnabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              {formData.exclusiveEnabled && (
                <div>
                  <label className="block font-syne text-sm font-medium text-text-secondary mb-2">
                    Price (USD) *
                  </label>
                  <input
                    type="number"
                    name="exclusivePrice"
                    value={formData.exclusivePrice}
                    onChange={handleChange}
                    step="0.01"
                    min="0"
                    required={formData.exclusiveEnabled}
                    className="w-full bg-bg-base border border-border-default rounded-md px-3 py-2 font-mono text-sm text-text-primary focus:outline-none focus:border-border-focus"
                    placeholder="199.99"
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Publication */}
      <div className="bg-bg-surface border border-border-default rounded-xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-syne font-medium text-text-primary">Publish to Storefront</h3>
            <p className="font-syne text-sm text-text-muted mt-1">
              {formData.published
                ? "This beat is visible to customers"
                : "This beat is hidden from the storefront"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleToggle("published")}
            className={`px-4 py-2 rounded text-sm font-mono uppercase ${
              formData.published
                ? "bg-badge-success-bg text-badge-success-text"
                : "bg-badge-warning-bg text-badge-warning-text"
            }`}
          >
            {formData.published ? "Published" : "Draft"}
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/admin/beats"
          className="btn-secondary h-10 px-5 text-sm uppercase font-syne font-medium"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary h-10 px-5 text-sm uppercase font-syne font-medium disabled:opacity-50"
        >
          {isLoading ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
