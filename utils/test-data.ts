/**
 * Test data generators.
 * All generators include a timestamp suffix so concurrent test runs never conflict.
 */

/** Generate a unique username for a test run */
export function uniqueUsername(prefix = 'user'): string {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

/** Generate a unique email for a test run */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
}

/** Generate a unique article title */
export function uniqueTitle(prefix = 'Test Article'): string {
  return `${prefix} ${Date.now()}`;
}

/** Standard test password — meets any typical minimum-length requirement */
export const TEST_PASSWORD = 'Password123!';

/** A pre-seeded test user for tests that need a valid login.
 *  These credentials are only valid against the live demo site.
 *  Tests that use mocked auth don't need this. */
export const SEEDED_USER = {
  email: 'e2etest@conduit.example.com',
  password: TEST_PASSWORD,
  username: 'e2etestuser',
};
