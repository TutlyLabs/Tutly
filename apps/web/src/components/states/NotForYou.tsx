"use client";

import NoDataFound from "@/components/NoDataFound";
import { useLook } from "@/lib/use-look";

import { NothingHere } from "./PageError";

/** A whole page that this role does not have. */
export const NotForYou = () =>
  useLook() === "new" ? <NothingHere /> : <NoDataFound message="Not found" />;
