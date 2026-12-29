// Removing a photo (S35, 29 Dec). Supabase Storage answers a delete it did not carry out (a file outside the
// member's own folder, one already gone, or one its rules refused) with no error and an empty list. Web and app
// used to ignore the answer and then delete the photo's row, so a failed removal left the file stored, readable by
// anyone who could see the member's profile and had its address, with nothing in the app pointing at it.
// The row is deleted only when this says the file itself was removed.

type Removed = { name?: string | null } | null | undefined;
export type RemoveResult = { data: Removed[] | null | undefined; error: unknown };

/** True only when Storage reports this exact file as removed. */
export function fileRemoved(result: RemoveResult, path: string): boolean {
  if (result.error || !Array.isArray(result.data)) return false;
  const last = path.slice(path.lastIndexOf('/') + 1);
  return result.data.some((o) => !!o?.name && (o.name === path || (o.name === last && last !== path)));
}

/** Paths in a folder listing, for removal. Folder entries (no id) are skipped: they are not files. */
export function filePaths(folder: string, files: { name: string; id?: string | null }[] | null | undefined): string[] {
  return (files ?? []).filter((f) => f.id !== null && !!f.name).map((f) => `${folder}/${f.name}`);
}
