import type { Db } from "@tutly/db";

import type { RecordedAct } from "./record-act";

type ActHandler = (db: Db, act: RecordedAct) => Promise<void>;

/** Turns an act into points and active days. Nothing listens yet. */
export const handleAct: ActHandler = () => Promise.resolve();
