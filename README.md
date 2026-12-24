# ResQ-Bite

A food-rescue marketplace. Restaurants list surplus food, students buy it at a price that falls as the pickup deadline approaches, and NGOs collect bulk or unclaimed food for free.

**Stack:** React, Vite, Tailwind CSS, Node.js, Express, MySQL 8, Google Maps

## How it works

| Role | What they can do |
|---|---|
| **Restaurant** | Publish surplus food, see who is coming, confirm pickups with a code, track revenue recovered |
| **Student** | Search and filter listings, claim one item at the live price, build a rescue streak |
| **NGO** | Claim whole listings for free: 10 or more items, or anything past its deadline |

1. A restaurant lists food with a starting price, a minimum price and a pickup deadline.
2. Fewer than 10 items goes to students. 10 or more, or anything unclaimed at the deadline, goes to NGOs.
3. Claiming returns a 6-character pickup code.
4. The restaurant enters the code to confirm the handover. Each code works once.

## Engineering highlights

- **No overselling.** Each claim runs in a transaction that locks the listing with `SELECT ... FOR UPDATE`. A test fires 40 simultaneous claims at the last item and checks that exactly one succeeds.
- **One pricing function.** [`pricing.js`](backend/src/services/pricing.js) calculates both the price shown and the price charged, so the client can never choose its own price.
- **Rules enforced on the server.** Roles, listing status, deadlines and the bulk threshold are checked in the API, not just hidden in the UI.
- **Validated input.** Zod schemas check request bodies for sign-up, login, listings, claims, pickups and reviews. SQL queries are parameterised.

## Run it locally

You need Node.js 22+ and MySQL 8.

```bash
# 1. Database. This drops and recreates the tables in resq_bite, then adds sample data.
mysql -u root -p < backend/schema.sql

# 2. API, at http://localhost:5000
cd backend
cp .env.example .env    # set DB_PASSWORD and JWT_SECRET
npm install
npm run dev

# 3. Web app, at http://localhost:5173 (in a second terminal)
cd resq-bite
cp .env.example .env    # the Google Maps key is optional
npm install
npm run dev
```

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

The API tests use a real MySQL server. They create their own `resq_bite_test` database and leave `resq_bite` alone. GitHub Actions runs them on every push, along with the frontend lint and build.

## API

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create an account |
| POST | `/api/auth/login` | Public | Log in and get a JWT |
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
| GET | `/api/stats` | Any | Own impact |
| GET | `/api/stats/leaderboard` | Any | Top rescuers |
| GET | `/api/stats/global` | Public | Landing page totals |

The API also has endpoints for reviews, notifications and restaurant profiles, which don't have screens yet.

## Known limits

- Payment happens at the restaurant; there is no online payment.
- Impact figures are estimates: 2.5 kg of CO₂ and 0.8 kg of food per item.
- The JWT is kept in `localStorage`. An `HttpOnly` cookie would be safer in production.

## Roadmap

- Live stock and price updates with WebSockets
- Screens for reviews, notifications and restaurant profiles
- Surplus forecasting, once there is enough sales history
