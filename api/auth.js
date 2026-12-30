// Auth helpers for the serverless API.
// Owner (super admin) key: SUPER_ADMIN_KEY env var (default "super123").
// Store staff use their store passcode via the x-store-key header (see store.js).

export { isSuperAdmin, getSuperKey } from './store.js';
