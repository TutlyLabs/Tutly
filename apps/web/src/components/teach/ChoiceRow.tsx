import { Tick } from "./Tick";

/** A row that is chosen with a tap anywhere on it. */
export function ChoiceRow({
  title,
  detail,
  lead,
  checked,
  onChange,
}: {
  title: string;
  detail: string;
  /** A picture between the tick and the name. */
  lead?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3.5 rounded-lg py-3.25">
        <Tick checked={checked} onChange={onChange} />
        {lead}
        <span className="min-w-0">
          <span className="text-item block truncate">{title}</span>
          <span className="text-muted-foreground text-small block truncate">
            {detail}
          </span>
        </span>
      </label>
    </li>
  );
}
