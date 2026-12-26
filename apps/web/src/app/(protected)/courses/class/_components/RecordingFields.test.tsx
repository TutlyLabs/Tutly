import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const worker = vi.hoisted(() => ({ isReady: false }));

vi.mock("@/lib/video-upload/use-can-upload", () => ({
  useCanUpload: () => worker.isReady,
}));
vi.mock("@/components/VideoUpload", () => ({
  VideoUpload: () => <div>upload box</div>,
}));

import { RecordingFields } from "./RecordingFields";

const render = (uploadedId: string | null = null) =>
  renderToStaticMarkup(
    <RecordingFields
      source="HLS"
      onSourceChange={vi.fn()}
      link=""
      onLinkChange={vi.fn()}
      uploadedId={uploadedId}
      onUploadedChange={vi.fn()}
      onUploadActiveChange={vi.fn()}
      hasUpload
    />,
  );

describe("RecordingFields", () => {
  beforeEach(() => {
    worker.isReady = false;
  });

  it("offers no upload while nothing can make a video of it", () => {
    expect(render()).not.toContain("upload box");
    expect(render()).not.toContain("pick a new file");
  });

  it("keeps a video that has arrived", () => {
    expect(render("video-1")).toContain("upload box");
  });

  it("offers it while a worker answers", () => {
    worker.isReady = true;
    expect(render()).toContain("upload box");
    expect(render()).toContain("pick a new file");
  });
});
