# Food Review Platform: My Design

## 1. Requirements

Clarifying quetions:

Are the dish review and restaurant reviews complete separate or are restaurant reviews and aggregate of the dish reviews?
Can a person leave 1 review per order? How many times can they review a restaurant / dish?
Should a user be able to edit or delete their own reviews.
Can reviews include photos?
Should there be review moderation?

### Functional

- Users can see a list of restaurants that they have ordered from.
- Users can choose to rate and leave ONE review per order for a restaurant they have ordered from.
- Under the same review, users can also rate and review a particular dish. The dish gets a thumbs up or down.
- Users should Not be able to rate and leave a reivew for restaurants they have Not ordered from and dishes they have not ordered.
- Editing and deleting reviews are allowed within 30 days or delivery.
- Users can upload up to 5 photos per review.
- Restaurant's home page should show the restaurants average rating and the review page should show reviews in whatever filter order (relevance, newest, etc). Relevance can be most voted reviews, reviews with certain key words, etc
- Ratings are aggregated and averaged.
- Browsing review should be an infinite scroll (standard behavior found in amazon, and other apps)

### Non-functional

- High availability. Orders are happening all the time and peak times are during lunch and dinner hours.
- Data can be eventually consistent, but users should be able to see their own review right away. Delayed reviews are not blocking and critical unlike payments.
- This service will likely be read heavy. Maybe 100 to 1 read to writes.
- Infinite scroll browsing reviews should be relatively smooth, not taking more than 200ms p99 to load the next 10 reviews.

### Out of scope

- Sumbitted reviews are put under pending and when they pass moderation, they will go live. Users will be notified if they do not pass moderation or if their review went through.
-

## 2. Estimates

- Orders: 10M / day nationally.
- Reviews: 10% 1M new reviews a day. 100 writes/s at peak hours
- Read: 50M daily active users \* 20 restaurant views = 1B views daily, 50k reads / s during peak hours

Storage:

- 500 word review ~ 2kb \* 1M = 2Gb / day
- photos 5mb x 5 = 25Mb - Phone maybe resize to 500kb \* 1M

## 3. API

```
listRestaurants(location_data, filter_settings, cursor)
listReviews(restaurant_id, food_id?, cursor, filter_settings)
getRestaurantById(id)
submitReview(order_id, data)
data: {
    restaurant_id,
    rating,
    content,
    images,
    food: {
        food_id,
        rating,
    }[]
    date,
}

```

## 4. Data model

```
ListRestaurantsResponse {
    restaurant_id,
    name,
    cover_image,
    star_ratings
}[]

GetRestaurantResponse {
    restaurant_id
    name,
    star_rating,
    images: string[],
    menu: Food[]
    reviews,
}

Food {
    food_id
    name
    star_rating
    reviews
}

FoodReview {
    name
    image
    rating
    timestamp
}

RestaurantReview {
    restaurant_id,
    rating,
    content,
    images: string[],
    timestamp
}

DB

Food
id INT PRIMARY_KEY AUTO_INCREMENT
FOREIGN KEY restaurant_id REFERENCES Restaurant(id)
rating_sum INT
rating_count INT
...rest of Food data

Restaurant
id INT PRIMARY_KEY AUTO_INCREMENT
rating_sum INT
rating_count INT
...rest of restaurant data

RestaurantReview
id INT PRIMARY_KEY AUTO_INCREMENT
FOREIGN_KEY user_id 
FOREIGN_KEY restaurant_id references Restaurant(id)
FOREIGN_KEY order_id references Orders(id)
content TEXT
rating INT
images TEXT[]
status PENDING | APPROVED | DENIED
claimed_at
order_id UNIQUE

FoodReview
PRIMARY KEY (order_id, food_id)
FOREIGN_KEY user_id 
FOREIGN_KEY food_id references Food(id)
FOREIGN_KEY order_id references Orders(id)
FOREIGN KEY food_to_order_id reference FoodToOrder(order_id, food_id)
rating BOOLEAN

FoodToOrder
PRIMARY KEY (order_id, food_id)
order_id
food_id
quantity INT

Orders
id INT PRIMARY_KEY AUTO_INCREMENT
FOREIGN_KEY user_id
FOREIGN_KEY restaurant_id
..rest of order data

SKIP LOCKED and lease timeout by checking claimed_at


```

## 5. High-level design

```
        listRestaurants(), submitReview()
Client  ---->  Restaurant service -------Redis--------> Restaurant DB
   |                                |                      ^
   |            submitOrder()       |                      |
   |--------> Order service -----> Orders DB               |
                                                           | 
                                                           |
             Moderation service ---------------------------|
```

Client talks to 2 external facing services, the Restaurant service and Order Service. RestaurantDB holds the list of restaurants and the reviews. Restaurant service handles reading restaurants and restaurant / food reviews. User submits an order through the order servie. A worker from the restaurant service async grab orders that are fulfilled to send a review form to user. Maybe a few hours after the order has been fulfilled so the customer has time to eat. Reviews are stored in the restaurant DB. The moderation service async processes the reviews that are pending. Since list and get restaurant will be read heavy, we can have the restaurant service read from redis. We can also store calculations such as grouping by cuisine, prefetching calculations such as sorting reviews by relavance etc.

## 6. Deep dives
Hot read path - Read replica. If we use Redis, we can load or prefetch popular restaurants and store precalculated data such as sorting restaurants by rating, cuisine, etc. Since we prefetch computed data, pagination can be served directly from redis if we have it. Else, the restaurant service can just serve it from the read replica. The users device can also cache previous page with a 1 minute invalidation.

For review pagination I would use cursor pagination so scrolling doesn't get slower the furter away i am. The cursor is the last item's timestamp + id. (sort value + id). id is the tie breaker.  

For popular restaurant, I would keep a Redis sorted set of review ids per restaurant per sort order. The body of the review can be cached separately. A new approved review is a single insert to the set and doesn't hainvalidate the page. If the cursor goes past what's cached, fall back to read replica. When a review is approved, we can just insert it into the id set so we don't have to invalidate the whole search result.

If we are not expecting moderation to happen within minutes or submitting a review, we don't really need a queue. Moderation service can look at the reviews table in Restaurant DB as the source of truth and use that as the queue. Since we are using RDS, a single row is locked when it is being processed by the worker so we don't double process the same job.

Review write correctness - The review+order ID is unique so we won't have double write. idempotency key can be used for the order service -> transaction service where client sends order idempotency key and order service stores it and writes transaction idempotency key. If using Stripe which maybe has a limited # of trans per second, we can have a worker in the transaction service grab pending orders with retrieses up to 3 times. Transaction idempotency key ensures a user doesn't double order. FOR UPDATE SKIP LOCKED 

Data grows by 2GB per day. I wouldn't shard purely by date because older reviews can still be relavant although reviews from 4+ years ago are probably less relavant. The most optimal way to shard the DB will probably by query result. The restaurants themselves don't need to be sharded because limited real estate means no new restaurants are popping up every hour. For reviews we can shard by most frequent or critical query. Probably by resturant_id because the user clicks on a restaurant to look at their reviews so we should at least have the reviews for restaurant x be on one machine.

Submitting own review should return the review in the response so the user can see their own review. If they exit the app and go back to it and they don't see their own review right away, I Honestly don't think it's the end of the world. I think replica lag is a very worth trade off to serve the app's heavy read needs.

If the moderation service is down, I think that's fine realistically even if it takes a day for reviews to be moderated that's fine. Moderation service grabs jobs from the restaurant DB anyway so we won't be losing review jobs. If Redis is down, then sorting or filtering will take a slightly longer. If S3 upload fails, we can retry, but if retry fails, we can just tell the user that the image fails to upload but the user can still submit the review anyway.
###

## 7. Bottlenecks / monitoring / next steps

-
