import Link from "next/link";
import { Plus } from "lucide-react";

import { MessageButton } from "@/components/learn/MessageButton";
import { useAddTodo } from "@/components/plan/AddTodo";
import { Ring } from "@/components/plan/Tick";
import type { CourseWork } from "@/lib/planner/types";
import { Button } from "@tutly/ui/button";
import { Row } from "@tutly/ui/row";

const OpenRing = () => (
  <span className="grid size-10 shrink-0 place-items-center">
    <Ring isOn={false} />
  </span>
);

/** For the first days. Each row goes away once it is done. */
export function FirstSteps({
  mentor,
  hasPicture,
  hasTodos,
}: {
  mentor: CourseWork["mentor"];
  hasPicture: boolean;
  hasTodos: boolean;
}) {
  const addTodo = useAddTodo();
  return (
    <>
      {mentor && (
        <Row
          lead={<OpenRing />}
          title="Say hello to your mentor"
          facts={`${mentor.name} answers your questions`}
        >
          <MessageButton userId={mentor.id} name={mentor.name} />
        </Row>
      )}
      {!hasPicture && (
        <Row
          lead={<OpenRing />}
          title="Choose your picture"
          facts="Your friends see it in chats"
        >
          <Button asChild size="sm" variant="secondary">
            <Link href="/profile">Choose</Link>
          </Button>
        </Row>
      )}
      {!hasTodos && (
        <Row
          lead={<OpenRing />}
          title="Add something of your own"
          facts="A record to write, a chapter to read, a call home"
        >
          <Button size="sm" variant="secondary" onClick={() => addTodo?.()}>
            <Plus />
            Add
          </Button>
        </Row>
      )}
    </>
  );
}
