import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("registers My Account and the Gate 3C/3D administration pages", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/admin/account").at(-1)?.routeId).toBe("/admin/account");
    expect(router.matchRoutes("/admin/network").at(-1)?.routeId).toBe("/admin/network");
    expect(router.matchRoutes("/admin/email").at(-1)?.routeId).toBe("/admin/email");
  });

  it("registers the public MailerLite webhook endpoint", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/api/public/mailerlite-webhook").at(-1)?.routeId).toBe("/api/public/mailerlite-webhook");
  });
});
