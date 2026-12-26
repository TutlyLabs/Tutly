// The production server refuses to start when a must-have secret is missing or
// still set to the placeholder that ships in the public repository. It logs the
// variable name, never its value. It runs at server start, not at module
// import, so `next build`, the phone app build, the image smoke tests and local
// development — none of which have real secrets — are unaffected.

/** Must-have secrets, each with the placeholder it has in the repo's examples. */
const REQUIRED = {
  BETTER_AUTH_SECRET: "topsecret",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/tutly_local",
};

export function requireSecrets(env = process.env) {
  if (env.NODE_ENV !== "production") return;

  const problems = [];
  for (const [name, placeholder] of Object.entries(REQUIRED)) {
    const value = env[name];
    if (!value) {
      problems.push(`${name} is not set`);
    } else if (value === placeholder) {
      problems.push(`${name} is still the public placeholder value`);
    }
  }

  if (problems.length === 0) return;

  for (const problem of problems) {
    console.error(`Refusing to start: ${problem}.`);
  }
  process.exit(1);
}
