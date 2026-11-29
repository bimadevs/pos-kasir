import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { resolveCanonicalOption } from "../../utils/productOptions";

const CREATE_NEW_SENTINEL = "__CREATE_NEW__";

interface CatalogOptionSelectProps {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  mode: "category" | "unit";
  allowCreate: boolean;
  createOptionLabel: string;
  createPlaceholder: string;
  onChange: (nextValue: string) => void;
}

export const CatalogOptionSelect: React.FC<CatalogOptionSelectProps> = ({
  id,
  label,
  value,
  options,
  mode,
  allowCreate,
  createOptionLabel,
  createPlaceholder,
  onChange,
}) => {
  const [creating, setCreating] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (creating) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [creating]);

  const canonicalValue =
    options.find((opt) => opt.toLowerCase() === value.trim().toLowerCase()) ??
    value;

  const previewResolved = draft.trim()
    ? resolveCanonicalOption(draft, options, mode)
    : "";
  const existingMatch = previewResolved
    ? options.find(
        (opt) => opt.toLowerCase() === previewResolved.toLowerCase(),
      ) ?? null
    : null;

  const commitDraft = () => {
    const resolved = resolveCanonicalOption(draft, options, mode);
    if (resolved) {
      onChange(resolved);
    }
    setDraft("");
    setCreating(false);
  };

  const cancelDraft = () => {
    setDraft("");
    setCreating(false);
  };

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-zinc-600 mb-1"
      >
        {label}
      </label>

      {creating ? (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <input
              id={id}
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitDraft();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelDraft();
                }
              }}
              placeholder={createPlaceholder}
              className="flex-1 min-w-0 h-10 px-3 text-xs font-medium text-zinc-900 bg-white border border-teal-600 rounded-xl ring-2 ring-teal-500/20 focus:outline-none placeholder:text-ink-muted"
            />
            <button
              type="button"
              disabled={!previewResolved}
              onClick={commitDraft}
              title="Pakai nilai ini"
              aria-label={`Simpan ${label.toLowerCase()} baru`}
              className="h-10 w-10 rounded-xl bg-action hover:bg-action-hover text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={cancelDraft}
              title="Batal"
              aria-label={`Batal tambah ${label.toLowerCase()}`}
              className="h-10 w-10 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {previewResolved && (
            <p className="text-xs text-ink-muted">
              {existingMatch ? (
                <>
                  Sudah tersedia di daftar:{" "}
                  <strong className="text-teal-800">{existingMatch}</strong>{" "}
                  (dipilih otomatis)
                </>
              ) : (
                <>
                  Akan disimpan sebagai:{" "}
                  <strong className="text-zinc-800">{previewResolved}</strong>
                </>
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="relative">
          <select
            id={id}
            value={canonicalValue}
            onChange={(e) => {
              if (e.target.value === CREATE_NEW_SENTINEL) {
                setDraft("");
                setCreating(true);
                return;
              }
              onChange(e.target.value);
            }}
            className="w-full h-10 appearance-none pl-3.5 pr-9 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs leading-normal focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-colors cursor-pointer"
          >
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            {allowCreate && (
              <option value={CREATE_NEW_SENTINEL}>{createOptionLabel}</option>
            )}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="w-4 h-4 text-zinc-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          />
        </div>
      )}
    </div>
  );
};
