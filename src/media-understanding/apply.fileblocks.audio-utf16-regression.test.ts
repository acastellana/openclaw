import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import type { MsgContext } from "../auto-reply/templating.js";

describe("media understanding: file block extraction", () => {
  let tempPaths: string[] = [];

  afterEach(async () => {
    for (const p of tempPaths) {
      await fs.rm(p, { recursive: true, force: true }).catch(() => {});
    }
    tempPaths = [];
  });

  it("does not misclassify audio/ogg as UTF-16 text and emit <file> blocks", async () => {
    // Craft a buffer that would previously trip the UTF-16 heuristic:
    // lots of 0x00 bytes, and (0x09 0x00) pairs decode as tabs in UTF-16LE.
    const buf = Buffer.alloc(4096);
    for (let i = 0; i + 1 < buf.length; i += 2) {
      buf[i] = 0x09; // "\t"
      buf[i + 1] = 0x00;
    }

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "openclaw-audio-utf16-"));
    tempPaths.push(dir);
    const filePath = path.join(dir, "sample.ogg");
    await fs.writeFile(filePath, buf);

    const { applyMediaUnderstanding } = await import("./apply.js");

    const ctx: MsgContext = {
      Body: "<media:audio>",
      MediaPath: filePath,
      MediaType: "audio/ogg",
    };

    await applyMediaUnderstanding({
      ctx,
      // File block extraction is enabled by default via gateway.http.endpoints.responses.files
      // defaults; we keep cfg empty to exercise that code path.
      cfg: {} as any,
    });

    expect(ctx.Body).toContain("<media:audio>");
    expect(ctx.Body).not.toContain("<file");
  });
});
