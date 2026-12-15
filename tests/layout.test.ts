import { expect, test } from "bun:test"
import { fileURLToPath } from "node:url"
import { auditLayout } from "txlab-kit/repo"

test("repository follows the Txlab Kit layout and line ceilings", () => {
  expect(auditLayout(fileURLToPath(new URL("..", import.meta.url))).join("\n")).toBe("")
})
