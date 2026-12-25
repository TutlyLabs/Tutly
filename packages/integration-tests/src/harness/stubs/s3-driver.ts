import { FSDriver } from "flydrive/drivers/fs";
import { inject } from "vitest";

export class S3Driver extends FSDriver {
  constructor() {
    super({ location: inject("storageDir"), visibility: "private" });
  }
}
