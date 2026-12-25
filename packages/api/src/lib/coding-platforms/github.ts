import { createPlatformFetch } from "./client";

const GITHUB_API = "https://api.github.com/users/";

const fetch = createPlatformFetch("GitHub");

export async function isHandleValid(handle: string): Promise<boolean> {
  const response = await fetch(`${GITHUB_API}${encodeURIComponent(handle)}`);
  return response.ok;
}

export async function getScore(handle: string) {
  try {
    const response = await fetch(`${GITHUB_API}${encodeURIComponent(handle)}`);
    if (!response.ok) throw new Error("User not found");

    const data = (await response.json()) as {
      public_repos: number;
      followers: number;
    };

    const score = data.public_repos * 10 + data.followers * 5;

    return {
      score: score.toString(),
      problemCount: data.public_repos,
      currentRating: data.followers,
    };
  } catch {
    throw new Error("Failed to fetch score");
  }
}
