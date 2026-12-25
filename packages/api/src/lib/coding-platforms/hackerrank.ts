import { createPlatformFetch } from "./client";

const fetch = createPlatformFetch("HackerRank");

const HACKERRANK_API = "https://www.hackerrank.com/rest/";

type HackerrankResponse = {
  status: boolean;
  models?: Array<Track>;
  error?: string;
};

type Track = {
  slug: string;
  practice: {
    score: number;
  };
};

const makeRequest = async <TResponse>(endpoint: string): Promise<TResponse> => {
  const response = await fetch(`${HACKERRANK_API}${endpoint}`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) throw new Error("Failed to fetch data");
  return response.json() as Promise<TResponse>;
};

export async function isHandleValid(handle: string): Promise<boolean> {
  const response = await fetch(
    `${HACKERRANK_API}hackers/${encodeURIComponent(handle)}`,
    { headers: { Accept: "application/json" } },
  );
  if (!response.ok) return false;
  const data = (await response.json()) as HackerrankResponse;
  return data.status;
}

export async function getScore(handle: string) {
  try {
    const data = await makeRequest<HackerrankResponse>(
      `hackers/${encodeURIComponent(handle)}/scores_elo`,
    );
    let score = 0;
    let currentRating = 0;

    for (const track of data.models ?? []) {
      if (track.slug === "algorithms" || track.slug === "data-structures") {
        score += Math.floor(track.practice.score);
        currentRating = Math.max(currentRating, track.practice.score);
      }
    }

    return { score: score.toString(), problemCount: 0, currentRating };
  } catch {
    throw new Error("Failed to fetch score");
  }
}
