import { describe, expect, test } from "bun:test";
import { DEMO_ACCOUNTS, DEMO_KEYS, isDemoEmail } from "./demo";
import { DEFAULT_ROLES } from "./permissions";

describe("demo accounts", () => {
  test("keys and emails are unique, emails are lowercase", () => {
    expect(new Set(DEMO_ACCOUNTS.map((a) => a.key)).size).toBe(DEMO_ACCOUNTS.length);
    expect(new Set(DEMO_ACCOUNTS.map((a) => a.email)).size).toBe(DEMO_ACCOUNTS.length);
    for (const a of DEMO_ACCOUNTS) expect(a.email === a.email.toLowerCase(), a.email).toBe(true);
    expect([...DEMO_KEYS]).toEqual(DEMO_ACCOUNTS.map((a) => a.key));
  });

  test("every demo role exists in the default roles, and there is one admin, one staff and two customers", () => {
    const roles = new Set(DEFAULT_ROLES.map((r) => r.name));
    for (const a of DEMO_ACCOUNTS) expect(roles.has(a.role), `${a.email} -> ${a.role}`).toBe(true);
    const count = (role: string) => DEMO_ACCOUNTS.filter((a) => a.role === role).length;
    expect([count("admin"), count("staff"), count("customer")]).toEqual([1, 1, 2]);
  });

  test("isDemoEmail: case-insensitive match, rejects others and empty values", () => {
    expect(isDemoEmail("admin@example.com")).toBe(true);
    expect(isDemoEmail("ADMIN@Example.com")).toBe(true);
    expect(isDemoEmail("admin@example.com.evil.test")).toBe(false);
    expect(isDemoEmail("someone@example.com")).toBe(false);
    expect(isDemoEmail("")).toBe(false);
    expect(isDemoEmail(null)).toBe(false);
    expect(isDemoEmail(undefined)).toBe(false);
  });
});
