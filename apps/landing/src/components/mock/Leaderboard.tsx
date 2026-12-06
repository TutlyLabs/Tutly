const rows = [
  ["1", "Ananya R.", "426"],
  ["2", "Rohan D.", "421"],
  ["3", "Meera S.", "418"],
  ["4", "Karthik V.", "409"],
  ["5", "Sana K.", "402"],
];

export function LeaderboardMock() {
  return (
    <div
      role="img"
      aria-label="A course leaderboard ranking five students by points earned from assignments."
      className="bg-navy text-navy-text w-full rounded-2xl p-2 shadow-(--shadow-window)"
    >
      <div aria-hidden>
        <div className="text-navy-muted flex items-center justify-between px-3 py-2 font-mono text-[0.625rem] tracking-widest uppercase">
          <span>Leaderboard · React cohort</span>
          <span>Points</span>
        </div>
        <ol>
          {rows.map(([rank, name, pts], i) => (
            <li
              key={rank}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === 0 ? "bg-amber text-navy" : ""}`}
            >
              <span className="w-5 font-mono text-xs opacity-70">{rank}</span>
              <span
                className={`grid size-7 place-items-center rounded-full text-[0.6875rem] font-semibold ${i === 0 ? "bg-navy text-amber" : "bg-navy-line"}`}
              >
                {name[0]}
              </span>
              <span className="flex-1 text-sm font-medium">{name}</span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {pts}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
