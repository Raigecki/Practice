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
- Load balancer for the order service so the app stays highly available. Load balancer adds timestamp.
- timeseries DB as single source of truth for the queue
- Relational database for orders info and transaction details
- a worker for the payment service that grabs jobs from the timeseries DB and updates status of order in RDB


```
```

## 7. Deep dives
### 7a.

### 7b.

### 7c.

## 8. Tradeoffs / what I'd do with more time
-
