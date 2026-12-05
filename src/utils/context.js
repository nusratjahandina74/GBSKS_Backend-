import { AsyncLocalStorage } from "node:async_hooks";

// ---------------------------------------------------------------------------
// Per-request project/branch context (Phase P1 — multi-database tenancy).
//
// The active project (which physical database a request may touch), the branch
// it is pinned to, and the resolved connection are stored in an AsyncLocalStorage
// store so that EVERY model call made during the request — including calls buried
// deep inside services — is automatically scoped without threading parameters
// through the whole call stack.
//
// This mirrors the existing school-side tenant context (utils/tenantContext.js)
// and is intentionally a SEPARATE storage so the untouched school code keeps
// working exactly as before.
// ---------------------------------------------------------------------------

export const contextStorage = new AsyncLocalStorage();

// Returns the active context or null when the request is outside any project
// scope (e.g. the login lookup that happens before authentication).
export const getContext = () => contextStorage.getStore() || null;

// Runs `fn` with the given context active for the synchronous and asynchronous
// work it triggers.
export const runWithContext = (ctx, fn) => contextStorage.run(ctx, fn);
