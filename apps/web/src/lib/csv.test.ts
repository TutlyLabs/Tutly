import { expect, it } from "vitest";

import { toCsv } from "./csv";

it("quotes names and never lets one run as a formula", () => {
  expect(
    toCsv([
      ["Name", "Points"],
      ['Rao, "Anu"', 12],
      ["=HYPERLINK(1)", null],
      ["-Ravi", 0],
    ]),
  ).toBe('Name,Points\r\n"Rao, ""Anu""",12\r\n\'=HYPERLINK(1),\r\n\'-Ravi,0');
});
