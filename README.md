# ResQ-Bite

A real-time food-rescue marketplace. Restaurants list surplus food, students buy it at a price that falls as the pickup deadline approaches, and NGOs collect bulk or unclaimed food for free.

**Stack:** React, Vite, Tailwind CSS, Node.js, Express, Socket.IO, MySQL 8, Docker, GitHub Actions

| Student: live prices and stock | Restaurant: live orders and pickup codes |
|---|---|
| ![Student dashboard with live prices and stock](docs/student.png) | ![Restaurant dashboard with new order notifications](docs/restaurant.png) |

## How it works

| Role | What they can do |
|---|---|
| **Restaurant** | Publish surplus food, see orders arrive live, confirm pickups with a code, track revenue recovered, edit their profile |
| **Student** | Search and filter listings, claim one item at the live price, rate collected orders, build a rescue streak |
| **NGO** | Claim whole listings for free: 10 or more items, or anything past its deadline |

1. A restaurant lists food with a starting price, a minimum price and a pickup deadline.
2. Fewer than 10 items goes to students. 10 or more, or anything unclaimed at the deadline, goes to NGOs.
3. Claiming returns a 6-character pickup code, and stock updates on every open screen.
4. The restaurant enters the code to confirm the handover. Each code works once.

## Engineering highlights

- **No overselling.** Each claim runs in a transaction that locks the listing with `SELECT ... FOR UPDATE`. A test fires 40 simultaneous claims at the last item and checks that exactly one succeeds.
- **Live updates.** Socket.IO sends stock changes to buyers and new orders to the right restaurant, always after the transaction commits.
- **One pricing function.** [`pricing.js`](backend/src/services/pricing.js) calculates both the price shown and the price charged, so the client can never choose its own price.
- **Safe sessions.** The login token is in an `HttpOnly`, `SameSite=Strict` cookie. The same cookie authenticates live connections.
- **Rules enforced on the server.** Roles, listing status, deadlines and the bulk threshold are checked in the API, not just hidden in the UI.
- **Ready to deploy.** One Docker image serves the API and web app, with a health check, settings checked at startup and a clean shutdown.

[TECHNICAL.md](TECHNICAL.md) explains the design decisions and trade-offs.

## Run it with Docker

```bash
docker compose up --build
```

Open http://localhost:5000. The database and sample data are set up for you.

## Run it for development

You need Node.js 22+ and MySQL 8.

```bash
# 1. API, at http://localhost:5000
cd backend
cp .env.example .env    # set DB_PASSWORD and JWT_SECRET
npm install
npm run db:setup        # creates the database and any missing tables
npm run db:seed         # adds sample data to an empty database
npm run dev

# 2. Web app, at http://localhost:5173 (in a second terminal)
cd resq-bite
cp .env.example .env    # the Google Maps key is optional
npm install
npm run dev
```

Sample listings expire after a few hours. `npm run db:reset` **deletes everything** in the database and adds fresh sample data. It is disabled in production.

Sample accounts, all with the password `password123`:

| Role | Email |
|---|---|
| Restaurant | `merchant@example.com` |
| Student | `student@example.com` |
| NGO | `ngo@example.com` |

## Tests

```bash
cd backend
npm test
```

The API tests use a real MySQL server. They create their own `resq_bite_test` database and leave `resq_bite` alone. On every push, GitHub Actions runs the tests, checks and builds the web app, then builds and starts the Docker version.

## API

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Check the app and database |
| POST | `/api/auth/register` | Public | Create an account and log in |
| POST | `/api/auth/login` | Public | Log in |
| POST | `/api/auth/logout` | Public | Log out |
| GET | `/api/auth/me` | Public | Who is logged in |
| GET | `/api/listings/active` | Any | Student listings with live prices |
| GET | `/api/listings/donations` | NGO | Bulk and unclaimed food |
| POST | `/api/listings` | Restaurant | Publish a listing |
| DELETE | `/api/listings/:id` | Restaurant | Cancel an active listing |
| GET | `/api/listings/merchant` | Restaurant | Own listings |
| GET | `/api/listings/merchant/stats` | Restaurant | Revenue and rescue totals |
| POST | `/api/orders/claim` | Student | Claim one item |
| POST | `/api/orders/donations/claim` | NGO | Claim a whole listing |
| GET | `/api/orders/history` | Any | Own orders |
| GET | `/api/orders/merchant` | Restaurant | Incoming orders |
| POST | `/api/orders/verify-pickup` | Restaurant | Confirm a pickup code |
| POST | `/api/reviews` | Customer | Rate a collected order |
| GET | `/api/reviews/restaurant/:id` | Any | A restaurant's ratings |
| GET / PUT | `/api/restaurants/profile` | Restaurant | Own profile |
| GET | `/api/notifications` | Any | Own notifications |
| PUT | `/api/notifications/read-all` | Any | Mark all as read |
| GET | `/api/stats` | Any | Own impact |
| GET | `/api/stats/leaderboard` | Any | Top rescuers |
| GET | `/api/stats/global` | Public | Landing page totals |

"Any" means any logged-in user.

## Known limits

- Payment happens at the restaurant; there is no online payment.
- Impact figures are estimates: 2.5 kg of CO₂ and 0.8 kg of food per item.
- Live updates assume one API server. Running several needs the Socket.IO Redis adapter.

## Roadmap

- Online payments
- Surplus forecasting, once there is enough sales history
