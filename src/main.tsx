/**
 * Entry of index.html: registers the app's card types, then mounts the ChloroFilOS React shell
 * with `mountChlorofil` (spec 09-architecture §5.1): one workspace on the app's own storage keys
 * (`createFixedWorkspaceDirectory`, decision 250), the built-in types and the first-run seed. The
 * deployment's `config.json` (runtime config, decision 96) may name an assistant endpoint.
 * Production builds register the service worker (public/sw.js).
 */
import { registerCardType } from "@chlorofil-os/core";
import { loadRuntimeConfig } from "@chlorofil-os/core/browser/runtimeConfig.js";
import {
  createFixedWorkspaceDirectory,
  createLocalAuditStorage,
  createLocalStorageAdapter,
  mountChlorofil,
  type MountOptions,
} from "@chlorofil-os/react";
import { seedWorkspace } from "./seed";
import { counterType } from "./types/counter";
import "@chlorofil-os/react/theme.css";
import "./index.css";

/** The app's storage keys. Device preferences, the theme too, are on `chlorofil:device`. */
const WORKSPACE_KEY = "chlorofil-app:workspace";
const AUDIT_KEY = "chlorofil-app:audit";

/**
 * `{ "assistant": { "endpoint": { "baseUrl", "workspaceId" } } }` of `config.json` as the mount's
 * `assistant` option; none when the file or the endpoint is missing.
 */
async function assistantOption(): Promise<Pick<MountOptions, "assistant">> {
  const config = (await loadRuntimeConfig()) as {
    assistant?: { endpoint?: { baseUrl?: unknown; workspaceId?: unknown } };
  } | null;
  const { baseUrl, workspaceId } = config?.assistant?.endpoint ?? {};
  if (typeof baseUrl !== "string" || typeof workspaceId !== "string") return {};
  return { assistant: { endpoint: { baseUrl, workspaceId } } };
}

/** Production builds only; a failed registration is logged and changes nothing. */
function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
    console.warn("Service worker not registered.", error);
  });
}

registerCardType(counterType);

const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");

mountChlorofil(container, {
  directory: createFixedWorkspaceDirectory(
    {
      workspace: createLocalStorageAdapter(WORKSPACE_KEY),
      audit: createLocalAuditStorage(AUDIT_KEY),
    },
    { title: "My workspace" },
  ),
  seed: seedWorkspace,
  ...(await assistantOption()),
});
registerServiceWorker();
