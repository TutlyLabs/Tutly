interface File {
  hidden?: boolean;
  readOnly?: boolean;
}

/** The page first, then how it looks, then what it does. */
const FIRST = [/\/index\.html$/, /\/App\.\w+$/, /\.(css|scss)$/];

const rankOf = (path: string) => {
  const rank = FIRST.findIndex((pattern) => pattern.test(path));
  return rank < 0 ? FIRST.length : rank;
};

/** What a student works in. Files that only the build needs stay closed. */
export const filesToOpen = (
  files: Record<string, File>,
  canWrite: (path: string) => boolean = () => true,
): string[] =>
  Object.entries(files)
    .filter(([, { hidden, readOnly }]) => !hidden && !readOnly)
    .map(([path]) => path)
    .filter((path) => !/^\/public\/|\/package\.json$/.test(path))
    .filter(canWrite)
    .sort((a, b) => rankOf(a) - rankOf(b));
