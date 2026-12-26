"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { useMemo } from "react";

import { useInstructorMode } from "../../sandbox/_components/instructorMode";
import {
  TUTLY_CONFIG_PATH,
  copyFlags,
  hiddenFrom,
  moveFlags,
} from "../../sandbox/_components/tutlyConfigFile";
import type { TreeNode } from "./types";

export function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  const sorted = [...paths].sort((a, b) => a.localeCompare(b));

  for (const path of sorted) {
    const clean = path.replace(/^\//, "");
    if (!clean) continue;
    const parts = clean.split("/");
    let level = root;
    let currentPath = "";

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      currentPath += `/${part}`;
      const isLast = i === parts.length - 1;

      if (isLast) {
        if (!level.find((n) => n.path === currentPath && n.type === "file")) {
          level.push({ type: "file", path: currentPath, name: part });
        }
      } else {
        let folder = level.find(
          (n) => n.type === "folder" && n.path === currentPath,
        ) as Extract<TreeNode, { type: "folder" }> | undefined;
        if (!folder) {
          folder = {
            type: "folder",
            path: currentPath,
            name: part,
            children: [],
          };
          level.push(folder);
        }
        level = folder.children;
      }
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.type === "folder") sortNodes(n.children);
    }
  };
  sortNodes(root);

  return root;
}

export function useFiles(opts?: { respectVisibleFiles?: boolean }) {
  const { sandpack } = useSandpack();
  const respectVisibleFiles = opts?.respectVisibleFiles ?? true;
  // Whoever edits the template sees every file, hidden ones with a mark.
  const isEditor = useInstructorMode();
  const config = isEditor
    ? (sandpack.files[TUTLY_CONFIG_PATH]?.code ?? null)
    : null;
  const listed = useMemo(
    () =>
      Object.keys(sandpack.files).filter(
        (p) => isEditor || !sandpack.files[p]?.hidden,
      ),
    [sandpack.files, isEditor],
  );
  const hidden = useMemo(
    () => (config === null ? new Set<string>() : hiddenFrom(listed, config)),
    [listed, config],
  );
  const paths = useMemo(() => {
    const all = listed;
    if (!respectVisibleFiles) return all;
    const visibleFromProps = sandpack.visibleFilesFromProps ?? [];
    if (visibleFromProps.length === 0) return all;
    const set = new Set<string>(visibleFromProps);
    return all.filter((p) => set.has(p));
  }, [listed, sandpack.visibleFilesFromProps, respectVisibleFiles]);
  const tree = useMemo(() => buildTree(paths), [paths]);

  const updateConfig = (change: (config: string) => string) => {
    if (config !== null) sandpack.updateFile(TUTLY_CONFIG_PATH, change(config));
  };

  return {
    files: sandpack.files,
    /** Every file this person may see, whatever is open. */
    listed,
    /** Kept from students. Always empty for anyone but the editor. */
    hidden,
    paths,
    tree,
    activeFile: sandpack.activeFile,
    visibleFiles: sandpack.visibleFiles,
    visibleFilesFromProps: sandpack.visibleFilesFromProps,
    addFile: (path: string, content = "") => {
      sandpack.updateFile(path, content);
    },
    renameFile: (oldPath: string, newPath: string) => {
      const file = sandpack.files[oldPath];
      if (!file) return;
      sandpack.updateFile(newPath, file.code);
      sandpack.deleteFile(oldPath);
      updateConfig((raw) => moveFlags(raw, { [oldPath]: newPath }));
    },
    duplicateFile: (path: string, newPath: string) => {
      sandpack.updateFile(newPath, sandpack.files[path]?.code ?? "");
      updateConfig((raw) => copyFlags(raw, path, newPath));
    },
    deleteFile: (path: string) => {
      sandpack.deleteFile(path);
    },
    deleteFolder: (path: string) => {
      Object.keys(sandpack.files).forEach((p) => {
        if (p === path || p.startsWith(path + "/")) {
          sandpack.deleteFile(p);
        }
      });
    },
    renameFolder: (oldPath: string, newPath: string) => {
      const affected = Object.keys(sandpack.files).filter(
        (p) => p === oldPath || p.startsWith(oldPath + "/"),
      );
      const moves: Record<string, string> = {};
      for (const p of affected) {
        const next = p.replace(oldPath, newPath);
        const file = sandpack.files[p];
        if (!file) continue;
        sandpack.updateFile(next, file.code);
        sandpack.deleteFile(p);
        moves[p] = next;
      }
      updateConfig((raw) => moveFlags(raw, moves));
    },
    setActive: (path: string) => sandpack.setActiveFile(path),
    updateCode: (path: string, code: string) => sandpack.updateFile(path, code),
  };
}
