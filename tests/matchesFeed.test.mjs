import { test } from "node:test";
import assert from "node:assert/strict";
import { feedIntervalMs, resultsVersion } from "../lib/matchesFeed.js";

const day = (...matches) => ({ today: { matches } });
const m = (status, result = "") => ({ id: "1", status, scoringStatus: "not_started", result });

test("homepage polls by what is happening today", () => {
  assert.equal(feedIntervalMs(day(m("completed"), m("live"))), 30000);
  assert.equal(feedIntervalMs(day(m("completed"), m("upcoming"))), 60000);
  assert.equal(feedIntervalMs(day(m("completed"))), 300000);
  assert.equal(feedIntervalMs({ today: null }), 300000);
  assert.equal(feedIntervalMs(null), 60000);
});

test("the results version changes with a result, not with a live score", () => {
  assert.equal(resultsVersion(day(m("live", "a"))), resultsVersion(day(m("live", "b"))));
  assert.notEqual(resultsVersion(day(m("live"))), resultsVersion(day(m("completed", "Kings won"))));
  assert.match(resultsVersion(null), /^[0-9a-z]+$/);
});
