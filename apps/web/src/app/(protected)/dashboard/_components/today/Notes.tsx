import { CloudOff, Lock } from "lucide-react";

const NOTE =
  "text-muted-foreground flex items-start gap-1.75 text-[0.84375rem] [&_svg]:mt-0.5 [&_svg]:size-3.75 [&_svg]:shrink-0";

export const OnlyYou = () => (
  <p className={`${NOTE} mt-6.5`}>
    <Lock aria-hidden />
    Only you see your own todos.
  </p>
);

export const OfflineNote = () => (
  <p role="status" className={`${NOTE} mt-3`}>
    <CloudOff aria-hidden />
    No connection. Everything you add and tick is kept here.
  </p>
);
