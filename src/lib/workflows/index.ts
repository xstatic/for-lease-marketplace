import { registerWorkflows } from "@lovable.dev/workflows-sdk";
import { mailerliteWebhook } from "./mailerlite-webhook";

export default registerWorkflows({ workflows: [mailerliteWebhook] });
