# Home loan rate checker

A small working model that answers one question: **would a lower home loan rate save me money after the cost of switching?**

## Run it

Open `index.html` in a browser. There is nothing to install or build.

Run the calculation tests with Node 20 or later:

    node --test

## What it does

- Compares your current rate with one you could get, and includes switching costs.
- Lets you choose to finish sooner (same EMI) or pay less monthly (same end date).
- Charts the total interest paid under both rates, with the same data as a table.
- Says plainly when switching is not worth it.
- Writes a message asking your bank for a lower rate.

## How it works

    inputs -> state -> Loan.compare() -> result, chart, table, message

| File | Purpose |
|---|---|
| `loan.js` | Loan calculations only, with no page code |
| `app.js` | Form, results, SVG chart and saved entries |
| `style.css` | Layout, light and dark themes, mobile view |
| `loan.test.js` | Tests for the calculations |

EMI uses the reducing-balance formula `P * r * (1 + r)^n / ((1 + r)^n - 1)`, where `r` is the monthly rate and `n` the number of months. Each loan is then run month by month to get its total interest. Costs are recovered in the first month when the interest saved reaches the switching cost.

## Limits

- Rates stay fixed for the whole loan, and prepayments and tax benefits are ignored.
- The starting values are examples. The app does not fetch live bank rates.

## Next steps

- Fetch current lender rates instead of asking the user for one.
- Support rate changes and part-prepayments.
