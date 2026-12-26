import { Clock } from "lucide-react";

import { Button } from "@tutly/ui/button";

import { RoundMark, WayIn } from "@/components/auth/WayIn";

export function OldLink({ onAgain }: { onAgain: () => void }) {
  return (
    <WayIn
      sign={
        <RoundMark>
          <Clock />
        </RoundMark>
      }
      title="This link is too old"
      text="A link works for one hour and only once."
    >
      <Button size="lg" className="w-full" onClick={onAgain}>
        Send a new link
      </Button>
    </WayIn>
  );
}
