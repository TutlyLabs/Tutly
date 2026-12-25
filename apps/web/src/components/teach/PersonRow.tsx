import { PersonAvatar } from "@tutly/ui/person-avatar";

import { LastClasses, type Visit } from "@tutly/ui/last-classes";

/**
 * A student with the last classes. On a phone the first line says who and what
 * to do, the second one how the last classes went.
 */
export function PersonRow({
  person: { id, name, username, image },
  last,
  note,
  middle,
  children,
}: {
  person: {
    id?: string | null;
    name: string;
    username: string;
    image: string | null;
  };
  last: readonly Visit[];
  /** A few quiet words before the last classes. */
  note?: React.ReactNode;
  /** Only where there is room for it. */
  middle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li
      data-slot="row"
      className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 md:flex md:gap-3.5 md:py-2.5"
    >
      <PersonAvatar accountId={id ?? username} src={image} size={40} />
      <div className="min-w-0 md:flex-1">
        <p className="text-item truncate">{name}</p>
        <p className="text-muted-foreground text-small truncate">{username}</p>
      </div>
      {middle && <div className="max-md:hidden">{middle}</div>}
      <p className="text-muted-foreground md:text-small text-[0.84375rem] max-md:col-start-3 max-md:row-start-2 max-md:text-right">
        {note}
      </p>
      <LastClasses
        visits={last}
        className="max-md:col-start-2 max-md:row-start-2 md:mx-2.5"
      />
      <div className="flex justify-end max-md:col-start-3 max-md:row-start-1">
        {children}
      </div>
    </li>
  );
}
