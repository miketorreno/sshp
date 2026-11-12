"use client";

import { useState, type Dispatch, type SetStateAction } from "react";

type SyncedDraft<T> = {
  record: T;
  value: T;
};

/**
 * A form's own copy of a fetched record, re-synced when the record changes.
 *
 * A form that reads the fetched record directly cannot hold an edit: the next
 * read puts the old value back. A form that copies it once at mount cannot accept
 * a change: a background refetch of a newer record is ignored. Neither is right,
 * so the copy is keyed on the fetched record itself.
 *
 * React Query's structural sharing returns the same object for unchanged data, so
 * a background refetch — including one at the same timestamp as the last write —
 * leaves the draft, and an edit in progress, alone. A committed change returns a
 * new object, so the draft adopts it. The draft is adjusted during render rather
 * than in an effect, so the form never paints the record it is about to replace.
 */
export function useSyncedDraft<T extends object>(
  record: T | undefined,
): {
  draft: T | null;
  setDraft: Dispatch<SetStateAction<T>>;
  update: <K extends keyof T>(field: K, value: T[K]) => void;
} {
  const [synced, setSynced] = useState<SyncedDraft<T> | null>(
    record === undefined ? null : { record, value: record },
  );

  if (record !== undefined && (synced === null || synced.record !== record)) {
    setSynced({ record, value: record });
  }

  const apply = (change: (value: T) => T) => {
    setSynced((current) =>
      current ? { ...current, value: change(current.value) } : current,
    );
  };

  const setDraft: Dispatch<SetStateAction<T>> = (action) => {
    apply(
      typeof action === "function"
        ? (action as (value: T) => T)
        : () => action,
    );
  };

  const update = <K extends keyof T>(field: K, value: T[K]) => {
    apply((current) => ({ ...current, [field]: value }));
  };

  return { draft: synced?.value ?? null, setDraft, update };
}
