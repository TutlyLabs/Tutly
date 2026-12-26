import { randomBytes } from "node:crypto";

const TEST_FILE = /\.(test|spec)\.[tj]sx?$/;
const word = () => randomBytes(6).toString("hex");

/**
 * Adds tests that must fail to every test file. When one of them passes, or is
 * gone, the test tools did not work as they should, and no result of that run
 * says anything.
 */
export function withControls(project) {
  const name = word();
  const files = Object.entries(project.files).map(([path, file]) => {
    if (!TEST_FILE.test(path)) return [path, file];
    // In a file with `it.only`, tests without it would not run.
    const add = /\b(it|test|describe)\.only\b/.test(file.code)
      ? "it.only"
      : "it";
    const controls = [
      `expect("${word()}").toBe("${word()}")`,
      `expect(["${word()}"]).toEqual(["${word()}"])`,
      `throw new Error("${word()}")`,
    ].map((check, n) => `${add}("${name}${n}", () => { ${check}; });`);
    return [path, { ...file, code: `${file.code}\n;${controls.join("\n")}` }];
  });
  const isControl = ({ name: title }) => title.startsWith(name);

  /** Takes the controls out again and says whether they did what they must. */
  const check = (outcome) => {
    const broken = new Set(outcome.fileErrors?.map(({ path }) => path));
    let isTampered = outcome.isTampered ?? false;
    const testsByPath = Object.fromEntries(
      Object.entries(outcome.testsByPath ?? {}).map(([path, tests]) => {
        const failed = tests.filter(
          (test) => isControl(test) && test.status === "fail",
        );
        // A file that did not even load has no tests at all.
        if (!broken.has(path) && !outcome.timedOut && failed.length !== 3) {
          isTampered = true;
        }
        return [path, tests.filter((test) => !isControl(test))];
      }),
    );
    return { ...outcome, testsByPath, isTampered };
  };
  return { project: { ...project, files: Object.fromEntries(files) }, check };
}
