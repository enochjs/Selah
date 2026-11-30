import {
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { atomicJson, readJson } from "../src/infrastructure/json-file";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "selah-json-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

it("writes private, complete JSON and leaves no temporary files", async () => {
  const file = path.join(root, "nested", "state.json");
  await atomicJson(file, { revision: 1 });
  await atomicJson(file, { revision: 2 });
  expect(await readJson(file)).toEqual({ revision: 2 });
  expect((await readFile(file, "utf8")).endsWith("}\n")).toBe(true);
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  expect(await readdir(path.dirname(file))).toEqual(["state.json"]);
});

it("keeps the previous file and removes the temporary file when serialisation fails", async () => {
  const file = path.join(root, "state.json");
  await writeFile(file, '{"revision":1}\n');
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  await expect(atomicJson(file, circular)).rejects.toThrow();
  expect(await readJson(file)).toEqual({ revision: 1 });
  expect(await readdir(root)).toEqual(["state.json"]);
});
