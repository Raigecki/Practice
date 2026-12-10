# System Design: Food Review Platform

**Format:** 45-minute mock interview. Claude plays the interviewer. Write your design in `design.md`
as you go. Claude answers clarifying questions, pushes on weak spots, and grades you at the end.

## Prompt (as the interviewer would say it)

> Design a platform where customers can leave reviews for restaurants and dishes they ordered,
> and other customers can browse those reviews when deciding what to order.

That's all you get. The rest comes from your clarifying questions.

## Suggested timeline

| Phase | Time | What "good" looks like |
|---|---|---|
| 1. Requirements | 5 min | Functional + non-functional, explicit scope cuts |
| 2. Estimates | 3 min | Rough QPS, read/write ratio, storage. Only the numbers that change a decision |
| 3. API + data model | 8 min | Core endpoints, entities, keys |
| 4. High-level design | 10 min | Boxes and arrows, one request traced end to end |
| 5. Deep dives | 15 min | 2–3 hard parts, with trade-offs said out loud |
| 6. Wrap-up | 4 min | Bottlenecks, what you'd do next, monitoring |

## Rules

- Ask questions before designing. Claude only reveals requirements you ask about.
- Say trade-offs out loud ("I'm picking X over Y because...").
- When stuck, say what you're thinking. Silence is the worst signal.
