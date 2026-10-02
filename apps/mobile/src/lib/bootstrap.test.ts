import assert from "node:assert/strict";
import { test } from "node:test";
import { hrefForBoot } from "./routes.js";

test("hrefForBoot maps routes", () => {
  assert.equal(hrefForBoot({ name: "auth" }), "/auth");
  assert.equal(hrefForBoot({ name: "profile" }), "/profile");
  assert.equal(hrefForBoot({ name: "chat" }), "/chat");
  assert.equal(
    hrefForBoot({ name: "connect", pendingToken: "abc" }),
    "/connect?token=abc",
  );
});
