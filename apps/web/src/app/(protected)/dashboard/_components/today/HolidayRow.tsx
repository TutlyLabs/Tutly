import { Umbrella } from "lucide-react";

import { Row, RowMark } from "@tutly/ui/row";

export const HolidayRow = ({ name }: { name: string }) => (
  <Row
    lead={
      <RowMark>
        <Umbrella aria-hidden />
      </RowMark>
    }
    title={name}
    facts="College closed"
  />
);
