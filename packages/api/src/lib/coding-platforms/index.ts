import { createLogger } from "@tutly/logger";

const logger = createLogger("api:coding-platforms");

export type ValidationResult = {
  valid: boolean;
  invalidFields: Array<string>;
  /** Could not be checked, so they are accepted as they are. */
  unavailableFields: Array<string>;
};

export type PlatformScore = {
  score: string;
  problemCount: number;
  currentRating: number;
};

export type PlatformScores = {
  [key: string]: PlatformScore | null | number | Record<string, number>;
  totalScore: number;
  percentages: Record<string, number>;
};

type PlatformModule = {
  isHandleValid: (handle: string) => Promise<boolean>;
  getScore: (handle: string) => Promise<PlatformScore>;
};

const PLATFORMS = {
  github: "github",
  codechef: "codechef",
  codeforces: "codeforces",
  hackerrank: "hackerrank",
  interviewbit: "interviewbit",
  leetcode: "leetcode",
} as const;

type Platform = keyof typeof PLATFORMS;

export async function validatePlatformHandles(
  handles: Record<string, string>,
): Promise<ValidationResult> {
  const validationPromises = Object.entries(handles).map(
    async ([platform, handle]) => {
      if (!handle) return { platform, status: "valid" as const };
      if (!(platform in PLATFORMS)) {
        return { platform, status: "invalid" as const };
      }
      const platformModule = (await import(
        `./${platform as Platform}`
      )) as PlatformModule;
      try {
        const isValid = await platformModule.isHandleValid(handle);
        return { platform, status: isValid ? "valid" : "invalid" } as const;
      } catch (error) {
        logger.warn({ err: error, platform }, "could not check handle");
        return { platform, status: "unavailable" as const };
      }
    },
  );

  const results = await Promise.all(validationPromises);
  const fieldsWith = (status: (typeof results)[number]["status"]) =>
    results.filter((r) => r.status === status).map((r) => r.platform);
  const invalidFields = fieldsWith("invalid");

  return {
    valid: invalidFields.length === 0,
    invalidFields,
    unavailableFields: fieldsWith("unavailable"),
  };
}

export async function getPlatformScores(
  handles: Record<string, string>,
): Promise<PlatformScores> {
  const scores = {
    totalScore: 0,
    percentages: {},
    ...Object.fromEntries(
      Object.keys(PLATFORMS).map((platform) => [platform, null]),
    ),
  } as PlatformScores;

  const scorePromises = Object.entries(handles).map(
    async ([platform, handle]) => {
      if (!handle) return;
      if (!(platform in PLATFORMS)) return;

      try {
        const { getScore } = (await import(
          `./${platform as Platform}`
        )) as PlatformModule;
        const score = await getScore(handle);
        scores[platform] = score;
        scores.totalScore += parseInt(score.score);
      } catch (error) {
        logger.error(
          { err: error, platform },
          "failed to fetch platform score",
        );
        scores[platform] = null;
      }
    },
  );

  await Promise.all(scorePromises);

  Object.entries(scores).forEach(([platform, score]) => {
    if (
      platform !== "totalScore" &&
      platform !== "percentages" &&
      score &&
      typeof score === "object" &&
      "score" in score
    ) {
      const scoreValue = score.score;
      if (typeof scoreValue === "string") {
        scores.percentages[platform] = Number(
          ((parseInt(scoreValue) / scores.totalScore) * 100).toFixed(2),
        );
      }
    }
  });

  return scores;
}
