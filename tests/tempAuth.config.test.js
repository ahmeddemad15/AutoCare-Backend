import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { isTempAuthEnabled } from "../config/tempAuth.js";

const originalNodeEnv = process.env.NODE_ENV;
const originalTempAuthEnabled = process.env.TEMP_AUTH_ENABLED;

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  if (originalTempAuthEnabled === undefined) {
    delete process.env.TEMP_AUTH_ENABLED;
  } else {
    process.env.TEMP_AUTH_ENABLED = originalTempAuthEnabled;
  }
});

test("temporary auth is opt-in in production and enabled in development", () => {
  process.env.NODE_ENV = "production";
  delete process.env.TEMP_AUTH_ENABLED;
  assert.equal(isTempAuthEnabled(), false);

  process.env.TEMP_AUTH_ENABLED = "true";
  assert.equal(isTempAuthEnabled(), true);

  process.env.NODE_ENV = "development";
  delete process.env.TEMP_AUTH_ENABLED;
  assert.equal(isTempAuthEnabled(), true);
});
