/**
 * Upper bound on the number of addresses a single discovery scan may expand
 * to. Keeps a typo like `10.0.0.0/1` from synchronously allocating billions
 * of strings in the main process and freezing the app.
 */
export const MAX_TARGET_HOSTS = 65536
