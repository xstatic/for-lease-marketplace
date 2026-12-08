// @vitest-environment node
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rolldown, type OutputOptions } from "rolldown";
import { expect, it } from "vitest";
import { isolateServerMetadata } from "../../nitro.config";

it("initializes real metadata before WebAuthn with production-style recursive vendor grouping", async () => {
  const directory = await mkdtemp(join(tmpdir(), "metadata-bundle-"));
  const entry = join(directory, "entry.mjs");
  const modules = join(process.cwd(), "node_modules");
  await writeFile(entry, `
    await import(${JSON.stringify(join(modules, "reflect-metadata/ReflectLite.js"))});
    const webauthn = await import(${JSON.stringify(join(modules, "@simplewebauthn/server/esm/index.js"))});
    export const ready = typeof Reflect.getMetadata === 'function' && typeof webauthn.verifyRegistrationResponse === 'function';
  `);
  const output: OutputOptions = {
    dir: join(directory, "bundle"), format: "esm",
    codeSplitting: { groups: [{
      test: /node_modules[/\\]/,
      name: (id) => id.match(/node_modules[/\\](@[^/\\]+[/\\][^/\\]+|[^/\\]+)/)?.[1] ?? "vendor",
    }] },
  };
  isolateServerMetadata(output);
  try {
    const bundle = await rolldown({ input: entry, platform: "node" });
    try {
      const built = await bundle.write(output);
      const chunk = built.output.find((item) => item.type === "chunk" && item.isEntry);
      if (!chunk) throw new Error("Missing metadata test entry");
      const result = await import(/* @vite-ignore */ pathToFileURL(join(directory, "bundle", chunk.fileName)).href);
      expect(result.ready).toBe(true);
      const polyfill = built.output.find((item) => item.type === "chunk" && item.name === "_libs/reflect-metadata-bootstrap");
      expect(polyfill?.type).toBe("chunk");
      if (polyfill?.type !== "chunk") throw new Error("Missing standalone metadata chunk");
      expect(Object.keys(polyfill.modules).some((id) => id.includes("@peculiar/x509"))).toBe(false);
    } finally {
      await bundle.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});