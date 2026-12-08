import { defineNitroConfig } from "nitro/config";
import type { OutputOptions } from "rolldown";

/** Keep the bootstrap polyfill out of recursively grouped WebAuthn vendor chunks. */
export function isolateServerMetadata(output: OutputOptions): void {
  if (output.codeSplitting === false) return;
  const splitting = typeof output.codeSplitting === "object" ? output.codeSplitting : {};
  output.codeSplitting = {
    ...splitting,
    groups: [
      {
        name: "_libs/reflect-metadata-bootstrap",
        test: /node_modules[/\\]reflect-metadata[/\\]/,
        priority: 100,
      },
      ...(splitting.groups ?? []),
    ],
  };
}

export default defineNitroConfig({
  hooks: {
    "rollup:before": (_nitro, config) => {
      const output = config.output as OutputOptions | OutputOptions[] | undefined;
      if (Array.isArray(output)) output.forEach(isolateServerMetadata);
      else if (output) isolateServerMetadata(output);
    },
  },
});