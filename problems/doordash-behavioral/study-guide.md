# DoorDash — Engineering Values + HM Chat (45 min)

Round 2, module 4. Interviewer: an Engineering Manager (likely your future HM) on Developer Insights.
Two halves: **behavioral stories** (~30 min) and **HM chat**: team fit, "why us", your questions (~10–15 min).

> A reported candidate passed every technical round and was **rejected on HM**. Treat this as a scored round.

---

## 1. What they're scoring (from your prep kit, verbatim categories)

| Rubric item | What they want to hear | Your story should show |
|---|---|---|
| **Relevant Experience** | Have you done work like ours (internal tools, dev platforms, full stack, ~80% BE)? | Concrete systems you built, your scope, scale numbers |
| **Ownership** | You improved outcomes *beyond your ticket* | You noticed a problem nobody owned, drove it to done, followed up after launch |
| **Make Room at the Table** | You build an inclusive team | You pulled in a quiet voice, onboarded or mentored someone, changed a process so more people could contribute |
| **1% Better** | You keep learning and keep iterating | A skill you deliberately built; a product you improved in steps with data |

Other things candidates report being asked in this round (2026 reports):
- How was performance evaluated at your last job? Who sets OKRs, and how?
- Deep dive into a project: biggest failure, what you'd do differently
- How do you use AI day to day?
- Disagreement or conflict, giving and receiving feedback, a production issue you caused

---

## 2. DoorDash values (memorize the names + one line each)

**Confirmed by your prep kit:** Be an owner · Make room at the table · 1% better every day.
The rest are widely cited from DoorDash's careers page and 2020 S-1. Third-party lists vary a little, so don't recite them as an exact official list.

| Value | One-line meaning | Phrase to drop naturally |
|---|---|---|
| **Be an owner** | Act like it's your company; no "not my job" | "Nobody owned it, so I picked it up" |
| **Make room at the table** | Include people and seek out other perspectives | "I made sure the on-call folks had a say before we decided" |
| **1% better every day** | Small, steady improvement, for yourself and the product | "We shipped v1, measured, then iterated" |
| **Bias for action** | Move fast; reversible decisions don't need consensus | "It was a two-way door, so I shipped behind a flag" |
| **Dream big, start small** | Big vision, small first experiment | "Long-term goal was X; first milestone was a 2-week MVP" |
| **Operate at the lowest level of detail** | Leaders know the details: metrics, code, edge cases | "I pulled the raw logs myself" |
| **Customer-obsessed, not competitor-focused** | Start from the user's pain. For you, the users are **internal engineers** | "I sat with 5 engineers and watched them use it" |
| **Truth-seeking** | Data over opinions; admit when you're wrong | "The data said my assumption was wrong, so we changed course" |
| **Think outside the room** | Look beyond the team or company for better ideas | "I looked at how Backstage/Spotify solved it" |

DoorDash **mission**: *"Grow and empower local economies."*
Culture extra: **WeDash**, where employees (engineers included) do deliveries as Dashers. Mention it if you've done it or plan to.

---

## 3. STAR, and how to actually use it

**S**ituation → **T**ask → **A**ction → **R**esult. Add **L**earning at the end (STAR-L).

| Part | Time | What goes here | Common mistake |
|---|---|---|---|
| **S**ituation | ~15 s | Company, team, system, why it mattered. One or two sentences. | 2 minutes of backstory |
| **T**ask | ~10 s | *Your* specific responsibility or goal | Describing the team's goal, not yours |
| **A**ction | **~60%** | 3–4 concrete steps **you** took, and **why** you chose each | "We did…"; vague verbs like "helped" or "worked on" |
| **R**esult | ~15 s | Numbers: latency, % adoption, hours saved, incidents down | No metric, or no result at all |
| **L**earning | ~10 s | What you do differently now | Skipping it. It's the "1% better" signal |

**Target length: 2–3 minutes per story.** Then stop and let them dig in.

Rules:
1. **Say "I", not "we".** They're hiring you. ("The team decided…" → "I proposed X, the team agreed.")
2. **Defend every Action.** Expect "Why that and not Y?" Have the alternative you rejected ready, with the trade-off.
3. **Quantify.** Use a rough number ("~40% fewer pages") over no number.
4. **Failure stories need real failure**, owned without blaming anyone, plus a concrete change you made afterward.
5. **Conflict stories**: disagree on the *idea*, respect the *person*, use data to decide, and the relationship stays intact.

### Example skeleton (shape only; use your real story)
> **S:** At [Co], our deploy pipeline took ~45 min and ~1 in 5 runs failed on flaky tests. Nobody owned CI.
> **T:** I was on the product team, but it was costing us roughly a day a week, so I took it on.
> **A:** (1) I pulled 30 days of CI data to find the top 10 flaky tests. (2) I quarantined them behind a tag instead of deleting them, so coverage stayed visible. (3) I parallelized the suite, choosing sharding over a bigger runner because of cost. (4) I wrote a one-page doc and got buy-in from the 3 other team leads.
> **R:** Pipeline went to ~15 min, flaky failures to <2%, and two other teams adopted the setup.
> **L:** Now I measure before proposing. The data is what won over the other leads.

---

## 4. Story bank: build 6 stories, reuse them across questions

Each story should cover 2–3 rows of the matrix. Fill this in, in rough bullets (don't write a script):

| # | Story (short name) | Ownership | Room at table | 1% better | Conflict | Failure | Ambiguity / bias for action |
|---|---|---|---|---|---|---|---|
| 1 | **Biggest project / deep dive** | ✔ | | ✔ | | | ✔ |
| 2 | **Went beyond my role** | ✔ | | | | | ✔ |
| 3 | **Disagreed with a peer, lead or other team** | | ✔ | | ✔ | | |
| 4 | **Failure / prod incident I caused** | ✔ | | ✔ | | ✔ | |
| 5 | **Helped someone grow / included a voice** | | ✔ | | | | |
| 6 | **Hard feedback I received + acted on** | | | ✔ | | ✔ | |

For each story, write:
```
Name:
S (1 line):
T (1 line, MY job):
A1 + why / alternative rejected:
A2 + why:
A3 + why:
R (numbers):
L:
Likely follow-ups: "what would you do differently?", "how did the other person react?", "how did you measure?"
```

1. The biggest project I had to do was the Automated Algo task implementation. Creator growth tasks (Tasks to help creators grow their following based on their niche and area) were solely done by hand by local operators. There are a lot of repeated monthly tasks so the goal was to use AI to automate those month tasks given a certain range. Previously the ops had to reach out to the algo team to get these automated tasks and the back and forth would take 1 - 2 weeks. At the time the model isn't as good as what we have today with claude so it needed very specific metrics in order to produce acceptable results. 
After gather requirements from PM's, OP's, I worked with BE on the API contract and push for the ability to iterate quickly such as cancelling a calculation because one calculation run takes 3 - 6 hours, task and the ability to reclaculate a cohort's tasks. I created an UI for the Ops to interface directly with the AI model. The ops can specify ranges such as reward range, task difficulty, etc and can split up tasks into cohort and iterate on those cohort before publishing them. I made sure all of the ranges were validated in the frontend and went into detail with PM to make sure that all related / coupled values are covered.
Overall their efficiency was greatly improved as creating automated tasks went from 1 - 2 weeks to 2 days.

2. The time I went above and beyond was when I was tasked with improving the approval process of tasks. For manually created creator growth tasks that have cash rewards, the Ops manager need to approve of those tasks. Originally they didn't need to but a mistake that costed a department 20k made it so that it was neccesary because there wasn't an audit trail. The result was that a lot of teams fell behind schedule as these tasks had to be approved one at a time.
My task was to design a way for these tasks to be grouped into batches so that the Ops manager can approve multiple tasks at once. The issue was that the task approval process used the company's internal roles and permission service, so after discussing with BE, this task would take them 1 month to implement which would miss the Creator summit deadline (1 week away).
So I just told them, Hold on, I have an idea. I spent a day making a prototype batch approval that shortcuts the companies internal permission service that sets the status of the task directly from awaiting approval to approved. The point is that only the Ops manager will have the permissions to use this tool. The permissions are and requests for upgrades are all owned by our team and BE don't need to interact with the company's internal approval tool. I then worked out the requirements with BE so we can have a full audit trail of who sent which tasks for approval and who approved it which still satisfy the requirements of having task approval. I showed it to the PM and BE and they loved it. We ended up finishing the project in 4 days. 

3. An advantage that I had coming into Tiktok from Microsoft was that Microsoft was very serious about accesibility. One example where this came in handy was during the vertical creator project. All of Tiktok's designers are based in China. The figma used layouts that were not intuitive for the general American audience and some of the icons used had different meanings across different cultures. There were also a lot of divs that were expected to be used as buttons but React lynx's aria roles are really flaky so it would be better to just use a buttom from the internal UI library. My biggest challenge was bringing up the issue of accesibility because their designers were overworked. I had to balance doing what is right for the customer with not overwhelming the designer. So I double checked with the content team which design needed to change and which were okay, and I did my best to explain to the designer that those symbols mean different things and why certain layouts were not intuitive. One thing that I've learned is to always include my manager in these conversations. When I do that I find that more than half of my suggestions make the final cut. Designers are very hesistant to change their design for whatever reason so I do my best to point to tangible data instead of relying on my intuition and personal anecdotes.

4. I have caused a failure in Prod one time. It had to do with fixing the footer of a page that splits off into 2 different logic. Normally this error would be caught by react strict mode, but it was turned off due to another team running a migration. I only tested the affected path before deploying because it was a small task and I didn't think it would cause an issue. It ended up that I was missing a nullish check so the whole page crashes when there is a null data. Luckily it was detected by our E2E tests within a couple hours of launching so I issued a hot fix shortly after. The obvious lesson to be learned at the time was obviously to be more meticulous about testing, but looking back there was a much more glaring issue that is the friction to test was extremely high. In order to test, i had to do a bunch of set up on my own mobile device, configure the CDN to connect to by hand and wait a couple of minutes for the result to show. WHen there is a lot of friction, people cut corners. Knowing what I know now and with AI being at the stage where it's at I would start exploring options to make testing easier such as creating a script that can automatically set up the configuration, or set up a testing server, and maybe possibly and emulator that can allow devs to more easily do manual testing and get a faster response time.

5. At my current role in fullset, there have been many times when I could have done something faster but I decided to wait and let another member of the team do it so that they could learn. One example is with E2E tests. We had a new member who had never worked with test cases before. I could've writtent the whole test suite in a day, but I decided to assign it to him so he can learn how E2E tests work which would be more beneficial for the team overall as it alleaves some pressure off of me and allows us to have 1 more on call person. I set up the boiler plat for the test suite, wrote a few tests and then showed him how to continue on. The most challenging part was helping him get into the mindset of testing. The obvious is of course to test the happy path (what we expect the user to do on our app). THe hard part is thiking about all of the ways that the user can break our app. Also how to make tests extensible by not hardcoding values but putting them inside environment variables and using fixtures to store data in between passes. One concrete signal was how he designed the tests for map tracking, going over all of the user's happy path and most of the possible ways the user would try to interact with the UI in different combinations,

6. The time I received hard feedback was about ownership. At the time I didn't know what ownership meant. Ownership means making sure that project gets executed end to end and that means constant communication of what I'm doing and asking for resources in a group chat for visibility. I was under the impression that involving a manager or colleagues escalates the seriousness, but it's simply a matter of visibility so the manager and other colleagues knows what I am doing and can help to redirect me if the priority happens to change or a feature becomes not worth it.
---

## 5. Question bank (practice out loud)

**Ownership**
- Tell me about a project you drove end to end.
- Tell me about something that fell between teams, and what you did.
- Tell me about a time you missed a commitment.
- Tell me about a time you went beyond your job description.

**Make Room at the Table**
- How have you contributed to an inclusive team culture?
- Tell me about someone you mentored or onboarded.
- Tell me about a time someone's perspective changed your decision.
- How do you make sure quieter teammates get heard?

**1% Better**
- How do you prioritize your own growth? What's something you learned recently?
- Tell me about iterating on a product after launch.
- Tell me about the hardest feedback you've received.

**Conflict / Collaboration**
- Tell me about disagreeing with your manager or tech lead.
- Tell me about working with a difficult stakeholder or another team.
- Tell me about pushing back on a product requirement.

**Failure / Judgment**
- Your biggest failure? What would you redo?
- A production issue you caused?
- Shipping fast vs. polishing: tell me about a time you had to choose.

**HM chat / context**
- Walk me through your background.
- Why DoorDash? Why this team?
- How was performance evaluated at your last job? Who set OKRs?
- How do you use AI in your day-to-day work?
- What kind of work energizes you? What drains you?
- What are you looking for in your next role or manager?

---

## 6. Prepared answers to write out (bullets only)

### "Tell me about yourself" (60–90 s)
Present (current role, scope, stack) → past (1–2 highlights that match internal tools / full stack / BE) → future ("that's why Developer Insights: …").

### "Why DoorDash / why this team?"
- **Team**: Developer Insights / Developer Console builds tools *for engineers*. Your customers sit next to you, so feedback loops are fast. It's shifting toward **agents + cost exploration**, so connect that to your AI interest.
- **Company**: Mention a real engineering-blog post you read. Logistics at scale means internal tools have big leverage.
- **You**: You enjoy making other engineers faster. Give an example of when you did that.

### "How do you use AI?" (they ask this a lot in 2026)
- **Concrete workflow**: plan with AI first → agent writes a first draft → **I review every diff** → tests prove it works.
- **Where it helps**: boilerplate, unfamiliar APIs, test scaffolding, exploring a codebase.
- **Where I'm careful**: architecture decisions, security, concurrency. LLMs cut corners there.
- **Real example**: something AI got wrong that you caught (this is gold).
- **Team angle**: shared prompts or rules files, keeping PRs small and reviewable.

### Project deep dive
Have a diagram in your head: components, data flow, your piece, scale numbers, one hard technical decision + trade-off, one thing you'd redo.

---

## 7. Questions to ask the HM (pick 2–3)
- What does success look like for this role in the first 6 months?
- How does Developer Insights decide what to build: user research with internal engineers, metrics, or top-down?
- Where is the team taking agents and cost exploration on the Backstage portal?
- How do you measure developer productivity or impact without making it a vanity metric?
- What's the biggest challenge the team faces right now?
- How do engineers grow here? What separates an E4 from an E5 on your team?

---

## 8. Day-of cheat sheet (memorize this box)

```
RUBRIC:  Relevant exp · Ownership · Make room at the table · 1% better
VALUES:  Owner · Room at table · 1% better · Bias for action · Dream big start small
         · Lowest level of detail · Customer-obsessed · Truth-seeking · Think outside room
MISSION: Grow and empower local economies
STAR:    S 15s · T 10s · A 60% (I, why, alternative) · R numbers · L what I changed
LENGTH:  2–3 min, then stop
RULES:   "I" not "we" · defend each action · quantify · real failure, no blame
AI:      plan → draft → I review every diff → tests · example where AI was wrong
ASK:     6-month success · how they pick what to build · agents/cost roadmap
```
