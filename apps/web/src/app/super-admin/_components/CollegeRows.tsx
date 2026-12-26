import Link from "next/link";

import { CollegeMark } from "@/components/auth/WayIn";
import { plural } from "@/lib/plural";
import { Badge } from "@tutly/ui/badge";
import { Row, Rows } from "@tutly/ui/row";

import { collegeHref, STATUS, type College } from "./words";

export function CollegeRows({ colleges }: { colleges: College[] }) {
  return (
    <Rows>
      {colleges.map((college) => (
        <Row
          key={college.id}
          className="relative"
          lead={<CollegeMark logo={college.logo} className="size-10" />}
          title={
            <Link
              href={collegeHref(college.id)}
              className="after:absolute after:inset-0"
            >
              {college.name}
            </Link>
          }
          facts={[
            plural(college._count.users, "person", "people"),
            college.admins === 0
              ? "Nobody runs it yet"
              : plural(college.admins, "admin"),
          ]}
        >
          {college.status !== "ACTIVE" && (
            <Badge variant="secondary">{STATUS[college.status]}</Badge>
          )}
        </Row>
      ))}
    </Rows>
  );
}
