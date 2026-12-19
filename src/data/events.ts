/**
 * Shared browser event names.
 *
 * Kept in a leaf module so helpers imported by `workspace.ts` (such as the
 * project register loader) can subscribe at module load without creating an
 * import cycle back into `workspace.ts`.
 */
export const REGISTER_UPDATED_EVENT = "ramsport-register-updated";
