# ResQ-Bite: Technical Architecture & Interview Guide

How the project works, why it was built this way, and how to explain it.

**Contents**

1. [Architecture](#1-architecture)
2. [Tech stack](#2-tech-stack)
3. [Database design](#3-database-design)
4. [Claiming food without overselling](#4-claiming-food-without-overselling)
5. [Pricing](#5-pricing)
6. [Live updates](#6-live-updates)
7. [Login and sessions](#7-login-and-sessions)
8. [Pickups and ratings](#8-pickups-and-ratings)
9. [Frontend](#9-frontend)
10. [Security summary](#10-security-summary)
11. [Testing and CI](#11-testing-and-ci)
12. [Running in production](#12-running-in-production)
13. [Trade-offs and limits](#13-trade-offs-and-limits)
14. [Interview Q&A](#14-interview-qa)

---

## 1. Architecture

```
Browser (React)
   |  HTTP: /api/...          WebSocket: /socket.io
   v                            ^
Express API  ---- after commit --- Socket.IO
   |
   v
MySQL 8 (InnoDB)
```

A request passes through these layers:

```
route -> verifyToken -> requireRole -> validate (Zod) -> controller -> MySQL
```

| Folder | What it holds |
|---|---|
| `backend/src/routes` | URLs and which checks each one needs |
| `backend/src/middleware` | Login, role and input checks |
| `backend/src/controllers` | What each endpoint does |
| `backend/src/services` | Shared logic: pricing, sessions, live updates, notifications |
| `backend/src/config` | Settings, database pool, transactions, business rules |
| `backend/db` | Tables and sample data |
| `resq-bite/src` | The React app |

**One origin.** The browser always talks to a single address. In development, Vite forwards `/api` and `/socket.io` to the API. In production, Express serves the built React files itself. This means no CORS setup, and strict cookies just work.

## 2. Tech stack

| Tool | Why |
|---|---|
| React + Vite | Reusable components and a fast development server |
| Tailwind CSS | Styling next to the markup |
| Express | Small, well-known API framework with simple middleware |
| Socket.IO | WebSockets with automatic reconnection and rooms |
| MySQL (InnoDB) | Related data, transactions and row locks |
| Zod | Checks and converts incoming data |
| bcryptjs | Slow, salted password hashing |
| jsonwebtoken | Signs the session token |
| helmet, express-rate-limit | Security headers and limits on login attempts |
| Docker, GitHub Actions | Same setup everywhere, checked on every push |

## 3. Database design

```
users --< restaurants --< surplus_listings --< orders --- reviews (one per order)
users --< orders
users --- user_stats (one per user)
users --< notifications
```

- **UUID keys.** IDs can't be guessed or counted, unlike 1, 2, 3. The cost is larger, more scattered indexes.
- **Money is `DECIMAL(10,2)`**, never a float, because floats can't store values like 0.1 exactly.
- **Constraints back up the code.** `UNIQUE(email)` and `UNIQUE(order_id)` on reviews hold even if two requests arrive together. The API turns the duplicate error into a 409.
- **`INDEX (status, pickup_end_time)`** matches the main browsing query: active listings before their deadline. MySQL finds the active rows, already sorted by deadline.
- **Times are stored in UTC.** The API and database can run in different timezones without shifting prices or deadlines. Streaks are the exception: they follow the calendar day in India.

## 4. Claiming food without overselling

**Problem.** One item is left and 40 students press Claim. If each request reads "1 left" before any of them writes, all 40 succeed.

**Solution.** Lock the row while claiming (`order.controller.js`):

```sql
SELECT * FROM surplus_listings
WHERE id = ? AND status = 'active' AND pickup_end_time > NOW()
  AND quantity_available > 0 AND quantity_available < 10
FOR UPDATE;
```

`FOR UPDATE` takes an exclusive lock on the row. The first request gets it, and the others wait. Once the first commits, each waiting request sees the new values. There is no stock left, so it gets a 409.

An ordinary `SELECT` is **not** blocked by this lock. InnoDB shows it the last committed version, so people can keep browsing during a claim.

All of this happens in one transaction, so it either all happens or none of it does:

1. Lock the listing and check the rules
2. Reduce the stock
3. Create the order with a pickup code
4. Update the user's stats and streak
5. Save notifications for the customer and the restaurant

`withTransaction` in `config/transaction.js` handles commit, rollback and returning the connection to the pool.

**Who gets what**

| Listing | Goes to |
|---|---|
| Fewer than 10 items, before the deadline | Students, one item at a time |
| 10 or more items | NGOs, the whole listing |
| Anything past its deadline | NGOs, the whole listing |

These rules are in the claim query itself. Calling the API directly doesn't get around them.

## 5. Pricing

The price falls in a straight line from the starting price to the minimum price:

```
ratio = time since listed / total time until the deadline     (kept between 0 and 1)
price = base - (base - min) * ratio
```

A ₹120 meal with a ₹60 minimum, listed for 4 hours, costs ₹90 after 2 hours.

`getCurrentPrice` in `services/pricing.js` is used to show the price **and** to charge it. The price is calculated again at the moment of claiming, so the browser never sends a price. The card on screen runs the same formula every second, only for display.

The maths is done in whole paise to avoid rounding errors.

## 6. Live updates

Without this, a student could look at food that sold a minute ago.

| Event | Sent to | When |
|---|---|---|
| `listing:updated` | All students and NGOs | Stock changes or a listing is cancelled |
| `listings:refresh` | All students and NGOs | New food is listed |
| `orders:refresh` | The restaurant, or the customer | A new order, or a confirmed pickup |
| `notification` | One user | Something happened to their order |

- **Rooms.** On connecting, each user joins `user:<id>` and `role:<role>`. A restaurant only receives its own orders.
- **Login needed.** The connection is checked with the same session cookie as the API.
- **Sent after the commit.** If events were sent inside the transaction and it then rolled back, screens would show a claim that never happened.
- **The database is still the truth.** Events only update the screen. A claim is always checked again in MySQL, so a missed event can never cause overselling.
- **Reconnecting.** Events sent while someone is offline are lost, so the page reloads its data when the connection returns.

**Why not polling?** Asking the server every few seconds is simpler, but it is always slightly out of date and sends many requests when nothing has changed.

## 7. Login and sessions

1. The user sends their email and password.
2. The API compares the password with the stored bcrypt hash.
3. It signs a JWT containing the user's ID and role, valid for 7 days.
4. The JWT is set as a cookie. The browser sends it back automatically.

| Cookie setting | What it prevents |
|---|---|
| `HttpOnly` | Page scripts can't read it, so an XSS bug can't steal the token |
| `SameSite=Strict` | Other websites can't make requests as the user (CSRF) |
| `Secure` (production) | It is only sent over HTTPS |

Because JavaScript can't read the cookie, the app calls `/api/auth/me` when it loads to find out who is logged in.

**What a JWT is.** Three parts: a header, a payload and a signature. The payload is encoded, not encrypted, so anyone holding the token can read it. The signature is made with a secret only the server knows, so changing `"role":"student"` to `"role":"merchant"` makes the token invalid.

**Why bcrypt and not SHA-256?** SHA-256 is designed to be fast, which helps someone guessing passwords. bcrypt is deliberately slow and adds a random salt to each password, so equal passwords get different hashes.

## 8. Pickups and ratings

- The pickup code is 6 characters from an alphabet without 0, O, 1 or I, so it is easy to read aloud. It uses `crypto.randomInt`, because `Math.random` is predictable.
- The restaurant sees waiting orders **without** their codes. The customer has to show the code, which proves they are the right person.
- A code only works for the restaurant that made the food, and only once.
- An order can be rated once, by the customer, after it has been collected.

Order status: `pending` (student) or `donated` (NGO), then `collected`.

## 9. Frontend

| Part | Job |
|---|---|
| `AuthContext` | Who is logged in |
| `LiveContext` | One live connection for the whole app |
| `ToastContext` | Short messages |
| `services/api.js` | Every API call in one place |

`useLiveEvent(name, handler)` lets a component react to an event and stops listening when the component is removed.

**Two bugs worth knowing about**

- **Endless reload.** `showToast` used to be a new function on every render. Loading failed, a message was shown, `showToast` changed, and that triggered loading again. `useCallback` keeps the function the same.
- **Old search results.** Typing quickly sends several searches, and an early one can finish last. Each request gets a number, and only the latest result is used.

## 10. Security summary

| Risk | Protection |
|---|---|
| Stolen passwords | bcrypt hashes |
| Password guessing | 20 login or sign-up attempts per 15 minutes for each IP address |
| Token theft through XSS | `HttpOnly` cookie, React escaping and a Content Security Policy |
| CSRF | `SameSite=Strict` |
| SQL injection | Placeholders for all user input |
| Changing prices or skipping rules | Everything is decided on the server |
| Using another role's features | `requireRole` on each route |
| Reading or changing others' data | Queries filter by the logged-in user's ID |
| Oversized requests | JSON limited to 10 KB |

## 11. Testing and CI

`npm test` runs 22 tests using Node's built-in test runner. The API tests use a real MySQL server, because a fake one couldn't prove that row locking works.

They cover:

- 40 simultaneous claims for one item
- The price shown matching the price charged
- Role and claim rules
- Pickup codes, ratings and streaks
- Live updates reaching the right people, and only them
- Database setup keeping existing data

On every push, GitHub Actions runs three jobs: backend tests, frontend lint and build, and a full Docker start with a health check and a clean shutdown.

## 12. Running in production

- **One Docker image**, built in two stages. Build tools stay in the first, so the final image is smaller. It doesn't run as root.
- **Settings checked at startup.** A missing setting stops the app with a clear message.
- **Database connection.** `DB_SSL=true` encrypts it. Without encryption, the app only logs in to a database on the same machine, or on a private network if `DB_PRIVATE_NETWORK=true`.
- **`/api/health`** checks the database too, so the host knows whether the app can really work.
- **Clean shutdown.** On `SIGTERM` the app finishes current requests and closes its connections.
- **Safe database setup.** `db:setup` only creates missing tables. `db:reset`, which deletes data, refuses to run in production.
- **`DEMO_MODE=true`** puts sample listings back on sale after they sell or expire, so a public demo is never empty.

## 13. Trade-offs and limits

| Decision | Benefit | Cost |
|---|---|---|
| Pessimistic lock (`FOR UPDATE`) | Simple and correct when many people want the same row | Claims for one listing happen one at a time |
| JWT instead of stored sessions | No database lookup on each request | A token can't be cancelled before it expires |
| Context instead of Redux | Little code for the small amount of shared state | Less suited to a large app |
| One server | Simple to run | Several servers would need the Socket.IO Redis adapter |
| `CREATE TABLE IF NOT EXISTS` | No extra tool | Changing existing tables would need real migrations |

Other limits: there is no online payment, impact figures are estimates, and an expired listing moves to the NGO page on its next load rather than live.

## 14. Interview Q&A

**Tell me about your project.**
"ResQ-Bite connects restaurants that have surplus food with students and NGOs. Prices fall as the pickup deadline gets closer, and bulk or unclaimed food goes to NGOs for free. It uses React, Express and MySQL, with WebSockets for live stock. The part I find most interesting is making sure the last item can't be sold twice."

**How do you stop two people from buying the last item?**
"Each claim runs in a transaction that locks the listing row with `SELECT ... FOR UPDATE`. The second request waits, then sees there is no stock and gets a 409. I have a test that sends 40 claims at once and checks that exactly one succeeds."

**Why not one `UPDATE ... SET quantity = quantity - 1 WHERE quantity > 0`?**
"That also prevents overselling, and it's a good option when stock is all you need. I need the listing's prices and times to calculate the charge, so I lock the row, read it and then write."

**What is the difference between optimistic and pessimistic locking?**
"Pessimistic locking makes others wait. Optimistic locking lets everyone try and checks a version number when saving, so conflicts have to retry. When many people want the same last item, there would be a lot of retries, so I chose pessimistic."

**Why send events after the commit?**
"If I sent them during the transaction and it rolled back, everyone would see a change that never happened."

**What if a WebSocket message is lost?**
"The screen may be out of date for a moment, but nothing breaks, because MySQL checks every claim. The page also reloads its data after reconnecting."

**How would you scale it?**
"The API keeps no session data in memory, so I could run several copies behind a load balancer. Live updates would need the Redis adapter so an event on one server reaches users on another, and Socket.IO's polling fallback needs sticky sessions. After that I'd look at caching the listings page."

**Why a cookie and not `localStorage`?**
"Any script on the page can read `localStorage`, so one XSS bug could leak the token. Scripts can't read an `HttpOnly` cookie. Cookies bring CSRF risk, which I handle with `SameSite=Strict`."

**How can a user be logged out everywhere?**
"Right now they can't, because a JWT stays valid until it expires. I'd use short-lived tokens with a refresh token stored in the database, or keep a version number on each user."

**Can someone change the price in the browser?**
"They can change what they see, but not what they pay. The request only contains the listing ID, and the server calculates the price."

**Why MySQL and not MongoDB?**
"The data is strongly related, and a claim changes several tables together. MongoDB supports transactions too, but a relational database with foreign keys fits this more naturally."

**What does ACID mean here?**
"Atomic: the stock, order, stats and notifications are saved together or not at all. Consistent: foreign keys and unique constraints always hold. Isolated: row locks keep claims from interfering. Durable: a committed claim survives a crash."

**What was a difficult bug?**
"The app showed one price and charged another, because the price drop was calculated when listing food but not when claiming it. I moved the calculation into one function used by both, and added a test that compares them."

**What would you improve next?**
"Online payments, a way to cancel sessions, and proper database migrations."
