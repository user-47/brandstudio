import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, createZip } from "./zip";

/** The read-back check uses Python's zipfile; it's "python" on Windows and "python3" elsewhere. */
const PYTHON = ["python3", "python"].find((cmd) => {
  try {
    execFileSync(cmd, ["-c", "import zipfile"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
});

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it.skipIf(!PYTHON)("writes an archive other tools can read back", async () => {
    const enc = new TextEncoder();
    const files = [
      { name: "brand-qa-01.png", data: enc.encode("first slide") },
      { name: "brand-qa-02.png", data: new Uint8Array([0, 255, 1, 254, 2]) },
    ];
    const blob = createZip(files, new Date(2026, 11, 1, 10, 30));
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "zip-")), "test.zip");
    fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));

    const out = execFileSync(
      PYTHON!,
      ["-c", "import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps({n:list(z.read(n)) for n in z.namelist()}))", file],
      { encoding: "utf8" },
    );
    const read = JSON.parse(out) as Record<string, number[]>;
    expect(Object.keys(read)).toEqual(["brand-qa-01.png", "brand-qa-02.png"]);
    expect(read["brand-qa-01.png"]).toEqual([...files[0].data]);
    expect(read["brand-qa-02.png"]).toEqual([0, 255, 1, 254, 2]);
  });
});
