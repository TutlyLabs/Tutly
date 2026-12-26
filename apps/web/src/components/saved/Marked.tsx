/** The text, with everything that was searched for on grey. */
export function Marked({ text, asked }: { text: string; asked: string }) {
  if (!asked) return <>{text}</>;
  const [low, find] = [text.toLowerCase(), asked.toLowerCase()];
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = low.indexOf(find); at !== -1; at = low.indexOf(find, from)) {
    const end = at + asked.length;
    parts.push(
      text.slice(from, at),
      <mark
        key={at}
        className="bg-track rounded-[4px] px-0.5 py-px text-inherit"
      >
        {text.slice(at, end)}
      </mark>,
    );
    from = end;
  }
  return (
    <>
      {parts}
      {text.slice(from)}
    </>
  );
}
