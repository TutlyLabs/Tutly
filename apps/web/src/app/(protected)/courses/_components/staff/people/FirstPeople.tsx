import Link from "next/link";
import { FileUp, UserRoundPlus, Users } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import type { NewRole } from "./AddPeople";

/** A course without students. */
export function FirstPeople({
  needsMentors,
  onAdd,
}: {
  needsMentors: boolean;
  onAdd: (role: NewRole) => void;
}) {
  return (
    <Section title="First steps" className="mt-0 max-w-[51.5rem]">
      <Rows>
        <Row
          lead={
            <RowMark>
              <FileUp aria-hidden />
            </RowMark>
          }
          title="Bring your students"
          facts="Names and roll numbers from any sheet"
        >
          <Button asChild>
            <Link href="/tutor/manage-users">Bring</Link>
          </Button>
        </Row>
        <Row
          lead={
            <RowMark>
              <Users aria-hidden />
            </RowMark>
          }
          title="Choose from your college"
          facts="Students who are on Tutly already"
        >
          <Button
            variant="secondary"
            aria-label="Choose students"
            onClick={() => onAdd("STUDENT")}
          >
            Choose
          </Button>
        </Row>
        {needsMentors && (
          <Row
            lead={
              <RowMark>
                <UserRoundPlus aria-hidden />
              </RowMark>
            }
            title="Choose mentors"
            facts="Each of them looks after a part of the students"
          >
            <Button
              variant="secondary"
              aria-label="Choose mentors"
              onClick={() => onAdd("MENTOR")}
            >
              Choose
            </Button>
          </Row>
        )}
      </Rows>
    </Section>
  );
}
