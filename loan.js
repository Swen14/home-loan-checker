// Pure loan maths. No DOM access, so it can be tested in Node.
(function (root) {
  const monthly = (annualRate) => annualRate / 12 / 100;

  // Standard reducing-balance EMI.
  function emi(principal, annualRate, months) {
    const r = monthly(annualRate);
    if (r === 0) return principal / months;
    const growth = Math.pow(1 + r, months);
    return (principal * r * growth) / (growth - 1);
  }

  // Month-by-month run of a loan. cumulative[m] = interest paid after m months.
  function schedule(principal, annualRate, payment) {
    const r = monthly(annualRate);
    if (payment <= principal * r) throw new RangeError("Payment never clears the loan");
    const cumulative = [0];
    let balance = principal;
    let paid = 0;
    while (balance > 0.01) {
      const interest = balance * r;
      paid += interest;
      balance = Math.max(0, balance + interest - payment);
      cumulative.push(paid);
    }
    return { months: cumulative.length - 1, interest: paid, cumulative };
  }

  // mode "lower-emi": same end date, smaller payment.
  // mode "finish-sooner": same payment, earlier end date.
  function compare({ principal, rate, months, newRate, cost, mode }) {
    const oldEmi = emi(principal, rate, months);
    const newEmi = mode === "finish-sooner" ? oldEmi : emi(principal, newRate, months);
    const before = schedule(principal, rate, oldEmi);
    // If the new rate is higher, the old payment may never clear the loan.
    const after = newRate < rate ? schedule(principal, newRate, newEmi) : before;
    const netSaving = before.interest - after.interest - cost;

    let breakEven = null;
    if (netSaving > 0) {
      for (let m = 0; m <= before.months; m++) {
        const afterPaid = after.cumulative[Math.min(m, after.months)];
        if (before.cumulative[m] - afterPaid >= cost) { breakEven = m; break; }
      }
    }
    const verdict = newRate >= rate ? "good-rate" : netSaving > 0 ? "switch" : "not-worth-it";
    return {
      oldEmi, newEmi: newRate < rate ? newEmi : oldEmi, before, after,
      netSaving, breakEven, monthsSaved: before.months - after.months, verdict,
    };
  }

  const api = { emi, schedule, compare };
  if (typeof module !== "undefined") module.exports = api;
  else root.Loan = api;
})(typeof window !== "undefined" ? window : globalThis);
