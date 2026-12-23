// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { emi, schedule, compare } = require("./loan.js");
const base = { principal: 5000000, rate: 9, months: 240, newRate: 8, cost: 10000, mode: "lower-emi" };
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not close to ${b}`);

test("EMI matches a hand-computed value", () => {
  // 1,00,000 at 12% for 12 months: a widely published textbook example.
  near(emi(100000, 12, 12), 8884.88, 0.01);
});
test("zero interest splits the principal evenly", () => assert.equal(emi(1200, 0, 12), 100));
test("schedule ends on time and total interest agrees with EMI x months", () => {
  const e = emi(5000000, 9, 240), s = schedule(5000000, 9, e);
  assert.equal(s.months, 240);
  near(s.interest, e * 240 - 5000000, 1);
});
test("a payment below the interest is rejected", () => assert.throws(() => schedule(5000000, 9, 1000), RangeError));
test("lower EMI keeps the end date", () => {
  const r = compare(base);
  assert.equal(r.monthsSaved, 0);
  assert.ok(r.newEmi < r.oldEmi);
  assert.equal(r.verdict, "switch");
});
test("finishing sooner saves more interest than lowering the EMI", () => {
  const r = compare({ ...base, mode: "finish-sooner" });
  assert.equal(r.newEmi, r.oldEmi);
  assert.ok(r.monthsSaved > 0);
  assert.ok(r.netSaving > compare(base).netSaving);
});
test("break-even is the first month savings cover the cost", () => {
  const r = compare(base), saved = (m) => r.before.cumulative[m] - r.after.cumulative[m];
  assert.ok(saved(r.breakEven) >= base.cost && saved(r.breakEven - 1) < base.cost);
});
test("a cost above the saving is not worth it", () => assert.equal(compare({ ...base, cost: 5000000 }).verdict, "not-worth-it"));
test("an equal or higher new rate changes nothing", () => {
  for (const newRate of [9, 10]) for (const mode of ["lower-emi", "finish-sooner"]) {
    const r = compare({ ...base, newRate, mode });
    assert.equal(r.verdict, "good-rate");
    assert.equal(r.newEmi, r.oldEmi);
  }
});
