// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
export function isTempAuthEnabled() {
  return (
    process.env.NODE_ENV === "development" ||
    process.env.TEMP_AUTH_ENABLED === "true"
  );
}
