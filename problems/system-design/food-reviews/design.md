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

```

## 4. Data model

```

```

## 5. High-level design

```

```

## 6. Deep dives

###

## 7. Bottlenecks / monitoring / next steps

-
