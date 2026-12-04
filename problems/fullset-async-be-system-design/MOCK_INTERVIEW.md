# Mock hiring manager interview: DoorDash Developer Console (45 min, ~80% BE / 20% FE)

This is a practice agenda, not a confirmed interview format.

**How it works:** one question at a time in chat. Answer → follow-up where useful → feedback → optional retry → next question.
Each answer is scored 1–5 on **clarity**, **ownership** ("I" decisions), **depth** (trade-offs), and **evidence** (a real outcome, with numbers if you have them).

## Questions

### A. Background and motivation (~8 min)

1. Walk me through your background, and what you're working on now. _(2 min)_

- For the past 4 of years I have worked on many different types of products, but the most relavant are probably the live data stream monitoring app that I built while I was a Microsoft and the Inspection workflow app that I built for FUllset app. At Microsoft and Tiktok I worked mostly on the frontend with the standard React Typescript stack. At Fullset I work on the fullstack with the frontend of the main application also using the standard React Typescript stack and the asynchronous backend infrastructure which is written in Python.

2. Most of your career has been frontend, and this role is about 80% backend. Why this move, and why should I be confident you can do it? _(90 sec)_
3. Why DoorDash, and why Developer Console specifically? _(90 sec)_

- I will answer both questions 2 and 3 in a single answer. I understand that this role is mostly backend, but I believe that it is precisely my frontend heavy experience both at Tiktok and Microsoft, Microsoft being the data streaming dashboard with triggers, and working on Tiktok's internal tools, that will give me the edge here. What I've found is that internal tools are often scattered and there are a lot of similar services and a lot of information scattered. when it comes to internal services and a lot of them are very unituitive to use, which leads to high ramp up time.

One project that I'm really proud of is the refactoring of the task approval system at Tiktok. Even though I didn't work on the backend code itself, I did participate in the design of the new architecture and data flow. And of course I also made a very the UI very intuitive for the project managers to use. I believe that I can contribute a great deal to the efficiency of developers and project managers. having worked on and worked with many internal dashboards and processes, I have a pretty good sense for what is good design.

I believe that during my recent experience working on Fullset's async service, I have really owned and dealth with real backend problems from building the job data model, scheduling, crash recovery, queues, cleaups. I hope that I can grow in my backend skills and become a more well rounded developer and also contribute through my strengths and diverse way of thinking.

What I like about working on internal tools is that my coworkers are my customers. One of my favorite projects at Tiktok actually was improving the campaign creator tool where I talked to the people who used the tool to get feedback on what was confusing about it and how it could be improved. I did a little research on how DevConsole got started and I like that it started out as a couple of useful tools and rew from there. I also want to grow in my backend skills while still utilizing my frontend experience. This role stood out to me because it's precitly mostly backend and its a service that product engineers use directly.

### B. Project deep dive (~15 min)

4. Tell me about the most technically complex backend system you've built. What was your part in it? _(3 min, then follow-ups)_

- For fullset I built the async-be architecture which includes the communication services as well as the map processing service. Communication services includes sending the user confirmation emails, push notifications, etc so that a user action that doesn't require an immediate response doesn't hang. The Map processor service takes a PDF of architectural floor plans, fans it out into multiple scrape jobs to scrabe basic info like sheet number, sheet name, permits, etc. The user then confirms that the info is correct or edits it, and then once confirmed, the map processor will take those pages and tile them so that the user can zoom, pan, and draw on them at high resolution.
  In order to make it more resilient postgress DB is the source of truth. SQS is just for wakeup
  Fan out and fan in, each page does its own job and the DB is locked with an idempotent key so 2 workers won't process the same page
  For crash recovery stale heartbeats put jobs back into the queue with up t 3 attempts

5. Tell me about a production issue you diagnosed. How did you find the cause, and how did you know it was fixed? _(2–3 min)_
6. Tell me about a technical trade-off you made. What did you give up, and would you make the same choice now? _(2–3 min)_

- One trade off was in regards to how each individual job of scraping and tiling would be processed. Initially I went with the all in one atomic design where the whole pdf was either successfully upload, scraped. Then the fan out happens here during the tiling. However this causes an issue where if a user uploads a really large pdf, that one worker will get stuck to scrape it. So I made the fan out happen earlier at the scrape level. The cost is needing more columns in the jobs table and to keep track of the parent job_id. I also had to implement retry and cleanup logic. What we gain is that we are able to utilize a simple fairness algorithm where the job belonging to a user with the least amount of jobs currently running gets the next available worker. In theory If 100 users upload at the same time, then everything will be slow because the round robin will want to try to process everyone's jobs. Given the cost and user constrains, Fullset doesn't expect more than 10 people to use this app in the near future. When the time comes, we will probably queue users > x and once they have more money, they can autoscale the container.

### C. Ownership and collaboration (~12 min)

7. Tell me about a project where the requirements were unclear. How did you decide what to build? _(2 min)_
8. Tell me about a time you disagreed with a teammate or stakeholder on a technical decision. _(2 min)_
9. Tell me about a time you missed a deadline, or a project didn't go as planned. _(2 min)_
10. Tell me about some difficult feedback you received. What changed afterward? _(2 min)_

### D. Working on an internal platform (~5 min)

11. You've shipped a Developer Console feature, but few engineers use it. What do you do? _(2 min)_

- Ok Before i even work on a feature, I should already know what problem I am trying to solve and who would benefit from it. With every service developed, I would always have at least some basic telemetry. I'll first figure out wher the drop of is. The first is that people don't know about it so I would set up a informational meeting with teams that I believe would benefit from it to show them. Second, it could be that the console is just not good, either too confusing, or not useful, which then I will also set up a meeting with teams that I believe should use it or have used it and ask for feedback. I will make one targeted fix at a time with a pilot team and measure task completion.

12. An upstream service that Developer Console depends on is slow or unreliable. How do you design your backend around that, and what does the engineer see in the UI? _(2–3 min)_

- My first instict would be to put these requests into a queue. so that the API call is not blocking the user, similar to the async-be I built with retry logic and dead letter qeueues. There will be a clean up job that clears out cancelled / dead jobs. The user will get a message of "The upstream service is experiencing a lot of traffic. We have queued your request -> { request_id, estimated_wait_time}.

-Say Developer Console has a service page that shows the owner, recent deployments, and who's on call, all from different systems. If the deployment system is slow, the rest of the page should still work. I'd load each section separately and set a short timeout on each call. For temporary failures, I might retry once after a short, random delay, as long as there's still time. If it keeps failing, a circuit breaker would stop calls for a bit so we don't make the problem worse. I'd also limit concurrent calls, so one slow service can't use up all our resources.

For data that can be a little old, like deployment history, I'd show the last saved copy and say, 'Last updated 10 minutes ago. Live data is unavailable.' On-call data is riskier, because old data could send someone to the wrong person. I'd make it clear that we can't confirm who's on call right now and link to the on-call system.

Changes are different. If someone is creating a new service, which might take a while, I'd save the request as a job, return a request ID, and let a worker process it. The UI would show its status. I'd use an idempotency key so a retry doesn't create the service twice. The upstream would need to support that too, or we'd need a way to check whether the service was already created. That matters because a timeout doesn't always mean the request failed. If we can't tell, I'd show 'Confirming status' instead of 'Failed.' After a few failed retries, I'd stop, alert the team, and make it safe to retry later.

I used a similar job approach at Fullset. Postgres stores the job state, SQS wakes the workers, and crashed jobs can be retried up to a limit.

Finally, I'd monitor errors and response times for each upstream, how old the saved data is, and how long jobs have been waiting. The main trade-off is freshness versus availability, and I'd decide that for each type of data."

### E. Your questions (~5 min)

13. What questions do you have for me? _(have 3 ready)_

## Session log

### Round 1 (written answers; overall score out of 5)

| Q   | Score | Fix first                                                                                     |
| --- | ----- | --------------------------------------------------------------------------------------------- |
| 1   | 3     | Start with Fullset and the backend work, add a timeline, end on why this role                 |
| 2   | 2.5   | Start with backend proof, not frontend; cut "I haven't worked extensively"                    |
| 3   | 1.5   | Doesn't say why DoorDash or why Developer Console; don't criticize internal tools             |
| 4   | 2.5   | Lists features; explain 2–3 decisions, what could fail, and the result. Remove "permits"      |
| 5   | -     | Not answered                                                                                  |
| 6   | 3.5   | Best answer. It isn't round robin, and extra jobs already queue. Say if you'd choose it again |
| 11  | 3     | Find out why first (usage data + interviews), then fix it and measure                         |
| 12  | 2     | Treat reads and writes differently. Don't claim the async backend has DLQs                    |

7–10 and 13: to do.
