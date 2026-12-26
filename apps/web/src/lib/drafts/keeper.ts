/** The code of one playground: paths and their contents. */
export type DraftFiles = Record<string, string>;

export interface ServerDraft {
  files: DraftFiles;
  version: number;
  savedAt: Date;
}

/** Work the server does not have yet, kept in this browser. */
export interface LocalCopy {
  files: DraftFiles;
  /** The server's version it was edited from. */
  basedOn: number | null;
  changedAt: number;
}

export interface DraftServer {
  load: () => Promise<ServerDraft | null>;
  save: (
    files: DraftFiles,
    basedOn: number | null,
  ) => Promise<{
    status: "SAVED" | "OUTDATED";
    version: number;
    savedAt: Date;
  }>;
  judge: (error: unknown) => SaveProblem;
}

export type SaveProblem =
  /** Saved a moment ago, so the next try will work. */
  | { kind: "busy" }
  | { kind: "offline" }
  /** Sending the same again cannot help, such as a draft that is too big. */
  | { kind: "refused"; message: string };

export interface DraftStore {
  read: () => LocalCopy | null;
  /** False when the browser has no room or does not allow it. */
  write: (copy: LocalCopy) => boolean;
  /** With `saved`, only while the copy holds nothing newer than that. */
  clear: (saved?: DraftFiles) => void;
}

export type DraftState =
  /** Nothing has changed since it was opened. */
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  /** Only on this device. `problem` says why the server will not take it. */
  | { kind: "local"; problem: string | null }
  /** Neither the server nor the browser could keep it. */
  | { kind: "unsaved" }
  /** Another tab or device has saved something else meanwhile. */
  | { kind: "conflict"; other: ServerDraft };

export function isSame(a: DraftFiles, b: DraftFiles): boolean {
  const paths = Object.keys(a);
  return (
    paths.length === Object.keys(b).length &&
    paths.every((path) => a[path] === b[path])
  );
}

export interface DraftStart {
  /** `null` to begin with the starter code. */
  files: DraftFiles | null;
  version: number | null;
  savedAt: Date | null;
  /** The browser holds work that still has to reach the server. */
  isAhead: boolean;
  other: ServerDraft | null;
}

/** What to open, given what the server and this browser have. */
export function decideStart(
  server: ServerDraft | null | "unreachable",
  local: LocalCopy | null,
): DraftStart {
  const known = server === "unreachable" ? null : server;
  if (!local || (known && isSame(known.files, local.files))) {
    return {
      files: known?.files ?? null,
      version: known?.version ?? null,
      savedAt: known?.savedAt ?? null,
      isAhead: false,
      other: null,
    };
  }
  const isFork = known !== null && known.version !== local.basedOn;
  return {
    files: local.files,
    // The server has lost its draft, so there is nothing to build on.
    version: server === null ? null : local.basedOn,
    savedAt: null,
    isAhead: true,
    other: isFork ? known : null,
  };
}

export const stateAtStart = ({ other, savedAt }: DraftStart): DraftState => {
  if (other) return { kind: "conflict", other };
  return savedAt ? { kind: "saved", at: savedAt } : { kind: "idle" };
};

/** Longer than the server wants between two saves. */
const IDLE_MS = 2_500;
const LONGEST_WAIT_MS = 20_000;
const FIRST_RETRY_MS = 3_000;
const LONGEST_RETRY_MS = 60_000;

interface KeeperOptions {
  server: DraftServer;
  store: DraftStore;
  /** What the editor shows when it opens. */
  files: DraftFiles;
  start: DraftStart;
  onState: (state: DraftState) => void;
  /** The server has a new version, which other tabs may want to show. */
  onSaved?: () => void;
  /** Another tab or device was ahead and nothing here was unsaved. */
  onReplace: (files: DraftFiles) => void;
}

/**
 * Keeps a draft safe. Every change goes to the browser at once and to the
 * server a moment later. Nothing leaves the browser before the server has it,
 * and nothing on the server is replaced without asking.
 */
export class DraftKeeper {
  private files: DraftFiles;
  private version: number | null;
  private isDirty: boolean;
  private isSaving = false;
  private saving = Promise.resolve();
  private isClosed = true;
  private other: ServerDraft | null;
  private isKept = true;
  private waitingSince: number | null = null;
  private retryMs = FIRST_RETRY_MS;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: KeeperOptions) {
    const { files, start } = options;
    this.files = files;
    this.version = start.version;
    this.isDirty = start.isAhead;
    this.other = start.other;
  }

  /** Starts saving. It can be closed and opened again. */
  open(): void {
    this.isClosed = false;
    if (this.isDirty && !this.other) this.schedule(0);
  }

  get current(): DraftFiles {
    return this.files;
  }

  /** False only while closing the page would lose work. */
  get isSafe(): boolean {
    return !this.isDirty || this.isKept;
  }

  change(files: DraftFiles): void {
    if (this.isClosed || isSame(files, this.files)) return;
    this.files = files;
    this.isDirty = true;
    this.keepLocally();
    if (this.other) return;
    this.waitingSince ??= Date.now();
    const waited = Date.now() - this.waitingSince;
    this.schedule(Math.max(0, Math.min(IDLE_MS, LONGEST_WAIT_MS - waited)));
  }

  /** Puts other code into the editor and keeps that. */
  replaceWith(files: DraftFiles): void {
    if (isSame(files, this.files)) return;
    this.change(files);
    this.options.onReplace(files);
  }

  /** Saves now, for example when the page is hidden or back online. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (!this.isDirty || this.isSaving || this.other || this.isClosed) return;
    this.saving = this.send();
    await this.saving;
  }

  /** Like `flush`, but also waits for a save that is on its way already. */
  async settle(): Promise<void> {
    await this.saving;
    await this.flush();
  }

  private async send(): Promise<void> {
    this.isSaving = true;
    this.waitingSince = null;
    const sent = this.files;
    this.options.onState({ kind: "saving" });
    try {
      const answer = await this.options.server.save(sent, this.version);
      if (answer.status === "SAVED") this.accepted(sent, answer);
      else await this.compareWithServer();
      this.retryMs = FIRST_RETRY_MS;
    } catch (error) {
      this.failed(error);
    } finally {
      this.isSaving = false;
    }
    // Typed while the last save was on its way.
    if (this.isDirty && this.files !== sent && !this.other)
      this.schedule(IDLE_MS);
  }

  /**
   * Ends a conflict. Returns the version that was not chosen, so that the
   * choice can be undone.
   */
  resolve(choice: "mine" | "other"): DraftFiles | null {
    const { other } = this;
    if (!other) return null;
    this.other = null;
    this.version = other.version;
    if (choice === "mine") {
      this.isDirty = true;
      this.keepLocally();
      this.schedule(0);
      return other.files;
    }
    const mine = this.files;
    this.take(other);
    return mine;
  }

  /** Looks for newer work from elsewhere while nothing here is unsaved. */
  async refresh(): Promise<void> {
    if (this.isDirty || this.isSaving || this.other || this.isClosed) return;
    const { version } = this;
    const latest = await this.options.server.load().catch(() => null);
    // Something may have been typed while waiting for the answer.
    if (!latest || this.isDirty || this.isSaving || this.isClosed) return;
    if (latest.version !== version) this.take(latest);
  }

  close(): void {
    this.isClosed = true;
    clearTimeout(this.timer);
  }

  private take(draft: ServerDraft): void {
    const isNew = !isSame(draft.files, this.files);
    this.files = draft.files;
    this.version = draft.version;
    this.isDirty = false;
    this.options.store.clear();
    if (isNew) this.options.onReplace(draft.files);
    this.options.onState({ kind: "saved", at: draft.savedAt });
  }

  private accepted(
    sent: DraftFiles,
    { version, savedAt }: { version: number; savedAt: Date },
  ): void {
    this.version = version;
    if (this.files === sent) {
      this.isDirty = false;
      this.options.store.clear(sent);
    } else {
      this.keepLocally();
    }
    this.options.onState({ kind: "saved", at: savedAt });
    this.options.onSaved?.();
  }

  private async compareWithServer(): Promise<void> {
    const latest = await this.options.server.load();
    if (!latest) {
      // Deleted elsewhere, so this becomes the first version again.
      this.version = null;
      this.schedule(0);
    } else if (isSame(latest.files, this.files)) {
      this.take(latest);
    } else {
      this.other = latest;
      this.options.onState({ kind: "conflict", other: latest });
    }
  }

  private failed(error: unknown): void {
    const problem = this.options.server.judge(error);
    const isRefused = problem.kind === "refused";
    const isFirstTry = this.retryMs === FIRST_RETRY_MS;
    if (problem.kind !== "busy" || !isFirstTry) {
      this.options.onState(
        this.isKept
          ? { kind: "local", problem: isRefused ? problem.message : null }
          : { kind: "unsaved" },
      );
    }
    if (isRefused) return;
    this.schedule(this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, LONGEST_RETRY_MS);
  }

  private keepLocally(): void {
    this.isKept = this.options.store.write({
      files: this.files,
      basedOn: this.version,
      changedAt: Date.now(),
    });
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    if (!this.isClosed) this.timer = setTimeout(() => void this.flush(), ms);
  }
}
