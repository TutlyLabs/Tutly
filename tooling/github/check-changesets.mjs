import { readdirSync, readFileSync } from "node:fs";

/**
 * A changeset for a package that gets no version is never used up. Then no
 * release is tagged, and one that is mixed stops the release at once.
 */
const { ignore } = JSON.parse(readFileSync(".changeset/config.json", "utf8"));

const wrong = readdirSync(".changeset")
  .filter((file) => file.endsWith(".md") && file !== "README.md")
  .flatMap((file) => {
    const [, names = ""] = readFileSync(`.changeset/${file}`, "utf8").split(
      /^---$/m,
    );
    const found = ignore.filter((name) =>
      new RegExp(`^["']?${name}["']?\\s*:`, "m").test(names),
    );
    return found.length > 0 ? [`${file}: ${found.join(", ")}`] : [];
  });

if (wrong.length > 0) {
  console.error(
    `These packages get no version. Name the app that uses them, such as "web":\n${wrong.join("\n")}`,
  );
  process.exit(1);
}
