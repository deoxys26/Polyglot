# PulseStream — Polyglot Event Ticketing & Live Telemetry Engine

**PulseStream** is a high-concurrency, production-grade backend engine built with **Node.js** and **Express 5** that demonstrates **Polyglot Persistence**—orchestrating **PostgreSQL**, **MongoDB**, **Redis**, and **Apache Cassandra** inside Docker containers so every data access pattern is handled by the storage engine best suited for it.

---

## System Architecture

```text
                        ┌──────────────────────┐
                        │   Client (API / App) │
                        └──────────┬───────────┘
                                   │
                                   ▼
                        ┌──────────────────────┐
                        │  Express 5 Server    │
                        │  (Zod + JWT + RBAC)  │
                        └──┬─────┬──────┬────┬─┘
                           │     │      │    │
         ┌─────────────────┘     │      │    └─────────────────┐
         ▼                       ▼      ▼                      ▼
┌─────────────────┐   ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│     Redis       │   │  PostgreSQL  │ │   MongoDB    │ │  Cassandra   │
│                 │   │              │ │              │ │              │
│ • Rate Limits   │   │ • Users      │ │ • Event Info │ │ • Live Chat  │
│ • Refresh Token │   │ • Inventory  │ │ • Venues     │ │ • Gate Scans │
│ • Seat Locks    │   │ • Orders     │ │ • Metadata   │ │ • Telemetry  │
│ • Event Cache   │   │ (ACID Money) │ │ (Flexible)   │ │ (High Write) │
└─────────────────┘   └──────────────┘ └──────────────┘ └──────────────┘
```

---

## Why Polyglot Persistence?

| Database | Driver | Responsibilities | Engineering Rationale |
| :--- | :--- | :--- | :--- |
| **PostgreSQL 17** | `pg` | Users, Roles, Ticket Inventory, Financial Orders | Enforces strict relational foreign keys, `CHECK` constraints (`available_seats >= 0`), row-level locking (`FOR UPDATE`), and full **ACID transactions** (`BEGIN`/`COMMIT`/`ROLLBACK`) to eliminate overselling. |
| **MongoDB 8** | `mongoose` | Event Catalog, Venues, Ticket Tiers, Dynamic Metadata | Supports polymorphic nested event schemas (concert setlists, hackathon tracks, sports details) without rigid table migrations. |
| **Redis 7** | `ioredis` | Cache-Aside Event Store, Distributed Seat Locks, Idempotency Keys, Refresh Token Store, Rate Limiters | Provides sub-millisecond in-memory reads/writes and automatic **TTL expiration** for 10-minute checkout locks (`SET NX PX`), session revocation, and abuse protection. |
| **Apache Cassandra 5** | `cassandra-driver` | Live Stream Chat History & Stadium Gate QR Scan Telemetry | Built on an LSM-Tree engine for massive append-only write throughput, partitioned by `(event_id, day_bucket)` with `TimeUuid` clustering for pre-sorted reads. |

---

## Core Production Engineering Features

* **Zero Double-Booking Concurrency Pipeline:**
  1. **Distributed Lock (`SET lock:seat:... NX PX 600000`):** Atomically holds a seat for 10 minutes during checkout and auto-releases abandoned carts via TTL.
  2. **Idempotency Keys (`Idempotency-Key`):** Caches payment receipts in Redis for 24 hours so network retries never charge a user twice.
  3. **ACID Checkout Transaction:** Locks inventory rows (`FOR UPDATE`), deducts stock, and writes order receipts atomically in PostgreSQL.
* **Dual-Token Authentication & RBAC:**
  * Short-lived stateless **Access Tokens** (`15m`) + revocable **Refresh Tokens** (`7d`) rotated in Redis.
  * Closure-based Role-Based Access Control (`restrictTo('ORGANIZER', 'ADMIN')`).
* **Multi-Tier Redis Rate Limiting:**
  * Global API limiter (`100 req / 60s`), strict auth brute-force limiter (`5 req / 15m`), and anti-scalper booking limiter (`3 req / 10s`).
* **Cache-Aside + Automatic Invalidation:** Serves hot event reads from Redis (`X-Cache: HIT/MISS`) and invalidates stale keys immediately upon `PATCH` updates.
* **Operational Resilience:** Fail-fast `Zod` startup `.env` validation, structured `Pino` logging, deep `/health` checks across all 4 databases, and graceful `SIGINT`/`SIGTERM` shutdown.

---

## Project Structure

```text
pulsestream/
├── docker-compose.yml              # PostgreSQL, MongoDB, Redis & Cassandra containers
├── package.json
└── src/
    ├── app.js                      # Express app, global middlewares & /health check
    ├── server.js                   # Bootstrap & graceful shutdown lifecycle
    ├── config/
    │   ├── env.js                  # Fail-fast Zod environment validator
    │   ├── databases.js            # Connection pools & shutdown managers
    │   ├── initPostgres.js         # Relational tables & constraints bootstrap
    │   └── initCassandra.js        # Keyspace & time-bucketed CQL tables bootstrap
    ├── controllers/                # HTTP request validation (Zod) & responses
    ├── middlewares/                # JWT auth, RBAC, Redis rate limiters & error handler
    ├── models/                     # Mongoose schemas (MongoDB)
    ├── repositories/               # Raw SQL, Mongo, and CQL data-access layer
    ├── routes/                     # Versioned REST endpoints (/api/v1/...)
    ├── services/                   # Business logic, caching & distributed locks
    └── utils/                      # AppError class & Pino logger
```

---

## Getting Started

### Prerequisites
* **Node.js** v20+
* **Docker Desktop** running locally

### 1. Clone & Install Dependencies
```bash
git clone [https://github.com/deoxys26/Polyglot.git](https://github.com/deoxys26/Polyglot.git)
cd Polyglot
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the root directory:
```env
NODE_ENV=development
PORT=8000

POSTGRES_URL=postgresql://pulse_admin:pulse_secret_password@localhost:5433/pulsestream
MONGO_URI=mongodb://localhost:27018/pulsestream
REDIS_URL=redis://localhost:6379
CASSANDRA_CONTACT_POINTS=127.0.0.1
CASSANDRA_LOCAL_DC=datacenter1
CASSANDRA_KEYSPACE=pulsestream

JWT_ACCESS_SECRET=replace_with_super_long_random_access_secret_key_123
JWT_REFRESH_SECRET=replace_with_super_long_random_refresh_secret_key_456
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
```

### 3. Spin Up All 4 Databases via Docker Compose
```bash
docker compose up -d
```
Wait ~30–45 seconds for Cassandra to finish initializing, then verify all containers are healthy:
```bash
docker compose ps
```

### 4. Start the Backend Server
```bash
npm run dev
```
Verify all 4 databases are connected at `http://localhost:8000/health`.

---

## API Reference (`/api/v1`)

### Health
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Deep health check pinging Postgres, MongoDB, Redis, and Cassandra |

### Authentication & Sessions
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/signup` | Public (Rate-Limited) | Register a `USER`, `ORGANIZER`, or `ADMIN` in Postgres |
| `POST` | `/api/v1/auth/login` | Public (Rate-Limited) | Authenticate & store 7-day Refresh Token in Redis |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate Access & Refresh token pair via Redis |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revoke Refresh Token immediately in Redis |
| `GET` | `/api/v1/auth/me` | Authenticated | Fetch current authenticated user profile |

### Event Catalog (MongoDB + Redis Cache-Aside)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/events` | Public | List published events (supports `?category=` & `?city=`) |
| `GET` | `/api/v1/events/:id` | Public | Get event details via Redis Cache-Aside (`X-Cache: HIT/MISS`) |
| `POST` | `/api/v1/events` | `ORGANIZER`, `ADMIN` | Create event in MongoDB & seed inventory in Postgres |
| `PATCH` | `/api/v1/events/:id` | Owner / `ADMIN` | Update event in MongoDB & invalidate Redis cache |

### High-Concurrency Bookings (Redis Locks + Postgres ACID)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/bookings/reserve` | Authenticated (Anti-Scalper) | Acquire 10-minute atomic Redis seat lock (`SET NX PX`) |
| `POST` | `/api/v1/bookings/confirm` | Authenticated + `Idempotency-Key` | Execute Postgres `FOR UPDATE` ACID transaction & release lock |
| `GET` | `/api/v1/bookings/my-orders` | Authenticated | Fetch user's confirmed ticket order history |

### Live Chat & Gate Telemetry (Apache Cassandra)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/live/:eventId/chat` | Authenticated | Append live stream chat message partitioned by `(event_id, day_bucket)` |
| `GET` | `/api/v1/live/:eventId/chat` | Public | Fetch latest time-ordered chat messages |
| `POST` | `/api/v1/live/:eventId/scans` | `ORGANIZER`, `ADMIN` | Record stadium gate QR ticket scan log |
| `GET` | `/api/v1/live/:eventId/scans` | `ORGANIZER`, `ADMIN` | Fetch recent gate scan telemetry |
