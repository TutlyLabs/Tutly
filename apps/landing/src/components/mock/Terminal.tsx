export function TerminalMock() {
  return (
    <div
      role="img"
      aria-label="A terminal adding the Tutly MCP server to an AI assistant, then the assistant importing a Zoom attendance report as a dry run before committing."
      className="border-navy-line overflow-hidden rounded-2xl border bg-[oklch(0.13_0.028_266)]"
    >
      <div
        aria-hidden
        className="font-mono text-[0.75rem] leading-relaxed sm:text-[0.8125rem]"
      >
        <div className="border-navy-line text-navy-muted border-b px-4 py-2.5 text-[0.6875rem]">
          terminal
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <p className="break-words">
            <span className="text-amber">$</span> claude mcp add tutly --env
            TUTLY_API_KEY=tutly_sk_… --{" "}
            <span className="whitespace-nowrap">npx -y @tutly/mcp</span>
          </p>
          <p className="text-navy-muted">
            <span className="text-navy-text">you</span> › Import last
            night&apos;s Zoom report for the React class.
          </p>
          <div className="border-navy-line bg-navy rounded-xl border p-3">
            <p className="text-navy-muted">
              tutly_import_attendance{" "}
              <span className="text-amber">dryRun: true</span>
            </p>
            <p className="mt-2">
              <span className="text-pass">58 matched</span> ·{" "}
              <span className="text-amber">2 ambiguous</span> ·{" "}
              <span className="text-fail">1 unmatched</span>
            </p>
            <p className="text-navy-muted mt-1">
              3 enrolled students absent from the report
            </p>
          </div>
          <p className="text-navy-muted">
            <span className="text-navy-text">assistant</span> › Two names match
            more than one student. Want to resolve those before I commit?
          </p>
        </div>
      </div>
    </div>
  );
}
