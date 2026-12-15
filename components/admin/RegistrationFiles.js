"use client";

import { useCallback, useEffect, useState } from "react";
import { DownloadIcon } from "@/components/admin/icons";
import { safeJsonResponse } from "@/lib/http";

// Buttons that open a player's private files (CNIC, receipt). The links are
// signed by the server only now, when the player is opened.
//   url:   GET .../[id]/files
//   items: [[field, label], ...]
export default function RegistrationFiles({ url, items }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setFiles(null);
    setError("");
    (async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        const data = await safeJsonResponse(res);
        if (!res.ok) throw new Error(data.error || "Could not load the files.");
        if (!cancelled) setFiles(data.files || {});
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load the files.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  if (error) {
    return (
      <p className="text-sm font-semibold text-brand-red">
        {error}{" "}
        <button type="button" onClick={retry} className="font-bold underline">
          Try again
        </button>
      </p>
    );
  }
  if (!files) return <p className="py-2 text-sm text-muted">Loading files...</p>;

  return (
    <div className="flex flex-wrap gap-3">
      {items
        .filter(([field]) => files[field])
        .map(([field, label]) => (
          <a
            key={field}
            href={files[field]}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink/10 px-3 py-2 text-sm font-bold text-green-dark transition hover:bg-green/10"
          >
            <DownloadIcon className="h-4 w-4" />
            {label}
          </a>
        ))}
    </div>
  );
}
