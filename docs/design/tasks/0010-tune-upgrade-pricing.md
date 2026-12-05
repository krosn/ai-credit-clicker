# Task 0010: Tune worker upgrade prices and confirm the ASDLC reading

- **Status:** Todo
- **Phase:** 1
- **Created:** 2026-12-05

## Why

Worker upgrades (AI Training, Adopt Frontier model, Enable Auto-approve, ASDLC) were added with placeholder prices, because none were specified. See [game design](../../game-design.md#worker-upgrades).

## Done when

- Kevin confirms or changes the ASDLC reading (L1 = ×1 start, L2 to L5 = ×10 to ×10,000; replaced-human share 10%, 20%, 33% at L3, L4, L5).
- Prices in `upgrades.*.costs` in `src/config.js` feel right in a play session.
- Decide whether upgrades should be paid from usage (now) or the budget.

## Notes

Added 2026-12-05. Also moved Reset game into a Settings menu.
