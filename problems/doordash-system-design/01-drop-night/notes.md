# Drop Night — Whiteboard

## 1. Clarifying questions
-theres 50k meals but 2M customers so only its first come first serve right?

- When should the user get placed into the queue? When the click buy?
- If a customer is about to checkout but insufficient funds or any stripe error? do they keep their spot in line or go to the back? Should we notify the user to update their billing info and give them a chance to still order?

-what are the limitations of our order processing service? can we handle 2 M in 60 seconds? 

## 2. Requirements

### Functional
- user can add up to 2 kits into their cart, 
- go to checkout
- user confirms all of their billing info and clicks submit
- Then the user gets placed into a queue
- User should get an notification when their order is successfully processed
- The experience should be similar to the Walmart Pokemon drawing.

### Non-functional
- waiting in queue should Not block the app. The user should be free to do other things while they are waiting in queue
- No overselling. Users should not be charged if the item is out of stock
- Users should not be charged twice for any reason 
- experience of adding items should be no different with 2M people. The app stays highly available.

### Out of scope
-

## 3. Back-of-envelope
- Assume 2M users hit buy within the first 60 seconds, that's 30k+ QPS trying to decrement invetory count to reserve a spot
- 50k kits, assume assume every user orders 1, only 2% of transactions wll succeed so extra orders need to be rejected quickly
- Stripe can do 1000 req / s so users wait around 60 sec  before their order succeeds or everything gets rejected and * 2 for leeway
- 1kb per row assuming data type is mostly short strings and numbers. 

Type	Rough size
int / bigint	4–8 bytes
timestamp	8 bytes
UUID	16 bytes (36 if stored as text)
short string (name, status, email)	~10–100 bytes
enum/boolean	1–4 bytes


## 4. Core entities / data model
- Item
    - id
    - name
    - price
    - remaining_amount
    - limit
- Order
    - id
    - item_id 
    - user_id
    - quantity
    - payment_method_id //stripe token
    - timestamp
    - status //in_queue | pending | fulfilled | failed | cancelled
    - client_idempotency_key
    - transaction_idempotency_key
- Transaction
    - id
    - idempotency_key
    - attempts
    - stripe_transaction_id
    - order_id
    - total_cost
    - status //success | failed
    - error
- Queue
    - timestamp
    - order_id
    - job_type

## 5. API
- HTTP
    - POST orders/submit
        - Payload:    
            - item_id
            - user_id //BE should know this based on auth token
            - quantity
            - payment_method_id 
            - client_idempotency_key
        - Response: 
            - 201
                - order_id
                - status: "pending"
                - timestamp
            - 409 sold out
            - 422 over limit
            - 200 debounce same idempotency_key

    - GET orders/order_id
        - order_id
        - timestamp
        - status
        - item_id
        - quantity
    
- RPC
    - queue_job(timestamp, order_id, job_type)
    - create_transaction(
        order_id, 
        transaction_idempotency_key,
        quantity,
        price_per_item,
        payment_method_id
        )
    - 

## 6. High-level design
<!-- Boxes + arrows in ASCII, or a numbered request flow -->
- There is a load balancer between client and order_service. thats one of the critical path under heavy load. Then order service checks catalog_DB for prices and items remaining, reserves a slot adds the  order to orders DB with status "submitted".

- From here there are two ways to go about this. We can either just have the worker use the orders DB as the queue because Postgress can easily handle 50k writes per second with a simple SKIP LOCKED mechanism so we do try to process the same job twice. And honestly for a one time event like this. This is probably the best choice in terms of complexity and implementing new infrastructure. The only thing we would have to implement is a scheme for retries and dead letter queues for status = 'dead'

- The other way is to use some kind of queue service such as SQS or Kafka. If lets say that there are multiple products for the campaign and we were expecting a million orders per second. The orders service will write 2 rows to the orders DB in 1 transaction. One is the order for record keeping, the other one for outbox, for a worker to create a job and insert into queue

INSERT INTO orders (id, status, ...) VALUES ('o_123', 'reserved', ...);
INSERT INTO outbox (id, topic, payload, published)
    VALUES ('m_1', 'charge', '{"order_id":"o_123"}', false);

A worker part of the transaction_service then checks the queue and initiates a new transaction. This is to prevent lost messages. The disadvantage is that a job can be added to the queue twice but we have the transaction idempotency key to handle that. For permanent failures, the transaction_service can call the orders_service to update the Orders_DB and the orders service can decide whether to hold the users spot (user a different card) or to kick the order out by setting status to expired and reset the stock. the order from the DB. Or the transaction service can do it asynchronously and the orders service can consume the transaction result from a different queue


client -> LB -> order_service    kafka (queue) <-----
                    |                  ^            |
    Catalog_DB  <------->  Orders_DB   |            |
                    |           ^---- Relay    transaction_service <-> Stripe
                    |                               |
                    -----> payment result <----------

```
```

## 7. Deep dives
### 7.1 Inventory contention — 33k req/s decrementing one counter. How do you avoid overselling and not melt the DB?
- The inventory count is a one hot row in catalog DB. every update locks it. so we can load the remainign count on Redis. DECRBY is atomic and redis is single threaded. It can handle 100k/s. If the result ever goes negative, roll it back and return sold_out. sold_out flag gets cached so the server can return early. 

### 7.2 Double charges — Stripe times out. How do you retry safely?
- we have the transaction idempotency key from the order. we send that to stripe on revery retry.

### 7.3 Retries + DLQ — transient vs permanent failures, backoff, what happens when all retries fail?
- For transient errors such as timeout or 500 errors, retry with exponential back off using idempotency key. For permanent errors, return to user with PAYMENT_FAILED. If retries fail, move to DLQ. check with Stripe for what happened before releasing the inventory.

### 7.4 Protecting Stripe — workers could exceed 1,000 req/s. How do you cap them?
- We can load a fixed worker pool rate limit per worker or a shared ongoing transaction token in redis.

### 7.5 Absorbing the spike — 2M users hit at 7:00:00. What sits in front of the order service?
- Load balancer spreads the load but doesn't reduce it. We can preemptively scale up the order service a little bit before the event begins. We can also rate limit user requests per user IP. The sold out flag also exits the service faster.

### 7.6 SQL vs NoSQL — which store for inventory, orders, transactions, and why?
- SQL. The data needs to always be consistent. The queries are also really straightforward.

### 7.7 2-per-user limit — a user fires parallel requests from 2 devices. How do you enforce max 2?
- The simplest is to only allow 1 order per user. DB can enforce unique property on user_id key. UNIQUE (user_id, event_id) + qty ≤ 2
Else, we have a small table user_event_limits to ensure that no two requests from the same user in total can exceed a quantity of 2.

### 7.8 Hold expiry — the hold times out but the charge is still in flight. What happens?
- The sweeper checks the status of the order. If it's pending, then it does not remove. Only if PAYMENT_FAILED does it remove. Pending orders are resolved only by the payment result or by reconciling with Stripe. Alert if anything is charging for more than 10 minutes.

### 7.9 Component failure — what if Redis crashes mid-event?
- What holds inventory is the catalog service / inventory DB and the Orders DB. If the redis crashes then we rebuild using a little bit of arithmetic. remaining = 50,000 − SUM(qty) of orders not EXPIRED

### 7.10 Fairness / bots — scripts grabbing everything at 7:00:00.001
- Anomaly detection? The bot is still bound by the per user limit. Their only advantage is the speed which there are captchas and stuff we can use right?


## 8. Tradeoffs / what I'd do with more time
-
