import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";

import { KEPT_DAYS } from "../lib/message-reports";
import { AWS_BUCKET_NAME, s3Client } from "../lib/s3";
import { defineJob } from "./define";

const DAY_MS = 24 * 60 * 60 * 1_000;
const AT_ONCE = 200;

/** Words and files of a message are gone for good some time after the college deleted it. */
export const forgetReportedMessages = defineJob({
  name: "message-reports.forget",
  lane: "bulk",
  input: z.object({}),
  repeat: { pattern: "40 3 * * *", timezone: "Asia/Kolkata" },

  async run(_input, { db }): Promise<{ forgotten: number }> {
    const messages = await db.message.findMany({
      where: {
        content: { not: "" },
        deletedAt: { not: null },
        reports: {
          some: {
            decision: "DELETED",
            decidedAt: { lt: new Date(Date.now() - KEPT_DAYS * DAY_MS) },
          },
        },
      },
      select: { id: true, type: true, content: true, senderId: true },
      take: AT_ONCE,
    });
    for (const { id, type, content, senderId } of messages) {
      if (type === "IMAGE" || type === "FILE") {
        const file = await db.file.findFirst({
          // The address comes from the writer and could name another's file.
          where: { publicUrl: content, uploadedById: senderId },
          select: { id: true, fileType: true, internalName: true },
        });
        if (file) {
          await s3Client.send(
            new DeleteObjectCommand({
              Bucket: AWS_BUCKET_NAME,
              Key: `${file.fileType}/${file.internalName}`,
            }),
          );
          await db.file.delete({ where: { id: file.id } });
        }
      }
      await db.message.update({
        where: { id },
        data: { content: "", metadata: { deletedByCollege: true } },
      });
    }
    return { forgotten: messages.length };
  },
});
