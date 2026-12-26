import { expect, it } from "vitest";

import { modelToUse } from "./assistant-model";

const models = ["models/pro", "models/flash-2", "models/tiny"].map((name) => ({
  name,
  displayName: name,
}));

it("takes the chosen model, or a quick one when the key does not have it", () => {
  expect(modelToUse(models, "models/pro")?.name).toBe("models/pro");
  expect(modelToUse(models, "models/gone")?.name).toBe("models/flash-2");
  expect(modelToUse(models, null)?.name).toBe("models/flash-2");
  expect(modelToUse(models.slice(0, 1), null)?.name).toBe("models/pro");
  expect(modelToUse([], "models/pro")).toBeUndefined();
});
