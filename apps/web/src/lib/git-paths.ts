/** Splits a repository path, refusing segments that change directory. */
export function encodeRepoPath(path: string): string {
  const segments = path.split("/");
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error("Invalid path");
  }
  return segments.map(encodeURIComponent).join("/");
}

/** Repository metadata belongs to the clone, never to an uploaded archive. */
export function isGitMetadataPath(path: string): boolean {
  return path
    .split(/[\\/]/)
    .some((segment) => /^\.git[. ]*$/i.test(segment.trim()));
}
