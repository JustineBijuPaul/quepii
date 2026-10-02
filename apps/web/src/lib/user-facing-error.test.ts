import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyHttpLike,
  messageSendCopy,
  userFacingMessage,
} from "./user-facing-error.js";

test("userFacingMessage hides Axios/HTTP internals", () => {
  const msg = userFacingMessage(new Error("AxiosError: Request failed with status code 503"));
  assert.equal(msg.includes("Axios"), false);
  assert.equal(msg.includes("503"), false);
  assert.ok(msg.length > 10);
});

test("classifyHttpLike maps offline", () => {
  assert.equal(classifyHttpLike(new Error("network offline")), "offline");
});

test("messageSendCopy offline guidance", () => {
  const copy = messageSendCopy({ offline: true, queued: true });
  assert.match(copy, /offline/i);
  assert.match(copy, /online/i);
});
