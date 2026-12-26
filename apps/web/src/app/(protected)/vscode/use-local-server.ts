"use client";

import { useEffect, useState } from "react";

/** Looks for the server that `npx tutly playground` starts on this computer. */
export function useLocalServer({
  assignmentId,
  userId,
}: {
  assignmentId?: string;
  userId: string;
}) {
  const [isConnected, setIsConnected] = useState(false);
  const [connectedDirectory, setConnectedDirectory] = useState<string | null>(
    null,
  );
  const [browserSupported, setBrowserSupported] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<{
    current: string;
    latest: string;
  } | null>(null);

  const [latestCliVersion, setLatestCliVersion] = useState<string | null>(null);

  useEffect(() => {
    runPreflightChecks();

    fetch("/api/cli/latest-version")
      .then((res) => res.json())
      .then((data) => {
        if (data.version) {
          setLatestCliVersion(data.version);
        }
      })
      .catch((err) =>
        console.error("Failed to fetch latest CLI version:", err),
      );
  }, [assignmentId]);

  useEffect(() => {
    if (isConnected) {
      return;
    }

    const interval = setInterval(runPreflightChecks, 2000);
    return () => clearInterval(interval);
  }, [isConnected]);

  const isVersionOutdated = (current: string, latest: string) => {
    try {
      const v1 = current.split(".").map(Number);
      const v2 = latest.split(".").map(Number);
      for (let i = 0; i < 3; i++) {
        const num1 = v1[i] || 0;
        const num2 = v2[i] || 0;
        if (num1 < num2) return true;
        if (num1 > num2) return false;
      }
      return false;
    } catch (e) {
      return false;
    }
  };

  const runPreflightChecks = async () => {
    // Check browser only once
    if (browserSupported) {
      const userAgent = navigator.userAgent.toLowerCase();
      const isBrave = !!(navigator as any).brave;
      const isSafari = /^((?!chrome|android).)*safari/i.test(userAgent);
      if (isBrave || isSafari) setBrowserSupported(false);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1000);

      const response = await fetch("http://localhost:4242/api/health", {
        headers: { "x-api-key": "tutly-dev-key" },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();

        // 1. Check Version
        if (data.version) {
          try {
            const latestRes = await fetch("/api/cli/latest-version");
            if (latestRes.ok) {
              const latestData = await latestRes.json();
              if (
                latestData.version &&
                isVersionOutdated(data.version, latestData.version)
              ) {
                setUpdateAvailable({
                  current: data.version,
                  latest: latestData.version,
                });
                setErrorMessage(
                  `CLI update required. v${latestData.version} is available.`,
                );
                setIsConnected(false);
                return;
              }
            }
          } catch (e) {
            // Ignore version check failure if offline or API error
            console.error("Failed to check latest version:", e);
          }
        }

        // 2. Verify .tutly/workspace.json if assignmentId is present
        if (assignmentId) {
          try {
            const metadataRes = await fetch(
              "http://localhost:4242/api/files/.tutly/workspace.json",
              {
                headers: { "x-api-key": "tutly-dev-key" },
                signal: controller.signal,
              },
            );

            if (!metadataRes.ok) {
              setErrorMessage(
                "Missing .tutly/workspace.json file. Are you in the correct directory?",
              );
              setIsConnected(false);
              return;
            }

            const metadataFile = await metadataRes.json();
            if (metadataFile.type !== "file" || !metadataFile.content) {
              setErrorMessage("Invalid .tutly/workspace.json file format.");
              setIsConnected(false);
              return;
            }

            const metadata = JSON.parse(metadataFile.content);
            if (metadata.assignmentId !== assignmentId) {
              setErrorMessage(
                `Incorrect assignment. Expected ${assignmentId}, found ${metadata.assignmentId}`,
              );
              setIsConnected(false);
              return;
            }

            if (metadata.userId && metadata.userId !== userId) {
              setErrorMessage(
                "User mismatch. This folder belongs to another user. Please delete it and re-clone.",
              );
              setIsConnected(false);
              return;
            }
          } catch (e) {
            console.error("Failed to verify assignment metadata:", e);
            setErrorMessage("Failed to verify assignment metadata.");
            setIsConnected(false);
            return;
          }
        }

        setConnectedDirectory(data.directory);
        setIsConnected(true);
        setErrorMessage(null);
        setUpdateAvailable(null);
      } else {
        setIsConnected(false);
      }
    } catch (error) {
      setIsConnected(false);
    }
  };

  return {
    isConnected,
    connectedDirectory,
    browserSupported,
    errorMessage,
    updateAvailable,
    latestCliVersion,
  };
}

export const setupCommandsFor = (assignmentId?: string) =>
  assignmentId
    ? [
        {
          command: `npx tutly assignment ${assignmentId}`,
          label: "Download the assignment",
        },
        {
          command: `npx tutly playground --directory ${assignmentId}`,
          label: "Start the server",
        },
        {
          command: `npx tutly doctor --dir ${assignmentId}`,
          label: "Check that all is well",
        },
      ]
    : [
        {
          command: "cd /path/to/project",
          label: "Go to your project",
        },
        {
          command: "npx tutly playground",
          label: "Start the server",
        },
      ];
