# Uber Clone — Microservices Backend

A scalable, event-driven ride-hailing backend inspired by Uber, built using Node.js, Express.js, MongoDB and RabbitMQ. The project follows a microservices architecture with independent services responsible for authentication, captain management, ride management and API routing.

## Features

- Microservices-based backend architecture
- Centralized API Gateway
- User and Captain registration and authentication
- JWT-based authentication with HTTP-only cookies
- Token blacklisting and secure logout
- Captain availability management
- Ride creation and acceptance
- Atomic captain assignment
- Event-driven communication using RabbitMQ
- Real-time ride notifications using long polling
- Independent databases for each microservice
- API rate limiting and security middleware
- Health and readiness endpoints
- Centralized error handling
- Graceful shutdown and environment validation

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | REST API development |
| MongoDB | Database |
| Mongoose | Database modelling |
| RabbitMQ | Asynchronous communication |
| Docker | Containerization |
| JWT | Authentication |
| Bcrypt | Password hashing |
| Axios | Inter-service communication |
| Express HTTP Proxy | API Gateway routing |
| Helmet | HTTP security |
| Morgan | Request logging |
| Express Rate Limit | API rate limiting |

## System Architecture

```mermaid
flowchart TD
    Client[Client Application] --> Gateway[API Gateway :3000]

    Gateway --> User[User Service :3001]
    Gateway --> Captain[Captain Service :3002]
    Gateway --> Ride[Ride Service :3003]

    User --> UserDB[(User Database)]
    Captain --> CaptainDB[(Captain Database)]
    Ride --> RideDB[(Ride Database)]

    Ride -->|User Authentication| User
    Ride -->|Captain Authentication| Captain

    Ride -->|Publish Events| RabbitMQ[RabbitMQ :5672]
    RabbitMQ -->|New Ride Events| Captain
```

## Microservices

| Service | Port | Database | Responsibility |
|---|---:|---|---|
| API Gateway | 3000 | None | Request routing and rate limiting |
| User Service | 3001 | uber_user | Passenger authentication and profiles |
| Captain Service | 3002 | uber_captain | Captain authentication, availability and ride notifications |
| Ride Service | 3003 | uber_ride | Ride creation, assignment and management |
| RabbitMQ | 5672 | None | Event-driven communication |
| RabbitMQ Management | 15672 | None | Message broker monitoring |

## Project Structure

```text
uber/
├── gateway/
│   ├── app.js
│   ├── server.js
│   └── package.json
├── user/
│   ├── controllers/
│   ├── db/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── app.js
│   ├── server.js
│   └── package.json
├── captain/
│   ├── controllers/
│   ├── db/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── service/
│   │   └── rabbit.js
│   ├── app.js
│   ├── server.js
│   └── package.json
├── ride/
│   ├── controllers/
│   ├── db/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── service/
│   │   └── rabbit.js
│   ├── app.js
│   ├── server.js
│   └── package.json
└── README.md
```

## Prerequisites

- Node.js 22.12 or later
- npm
- MongoDB or MongoDB Atlas
- Docker Desktop
- RabbitMQ
- Git
- Postman (optional)

## Installation

Clone the repository and navigate to the project directory.

Install dependencies for each microservice.

```bash
cd gateway
npm install
cd ../user
npm install
cd ../captain
npm install
cd ../ride
npm install
cd ..
```

## RabbitMQ Setup

Pull the RabbitMQ Docker image.

```powershell
docker pull rabbitmq:4-management
```

Create a RabbitMQ container using PowerShell.

```powershell
docker run -d `
  --name rabbitmq `
  --hostname rabbitmq `
  --restart unless-stopped `
  -p 127.0.0.1:5672:5672 `
  -p 127.0.0.1:15672:15672 `
  -e RABBITMQ_DEFAULT_USER=admin `
  -e RABBITMQ_DEFAULT_PASS=YOUR_ADMIN_PASSWORD `
  -v rabbitmq-data:/var/lib/rabbitmq `
  rabbitmq:4-management
```

Create a virtual host and application user.

```powershell
docker exec rabbitmq rabbitmqctl add_vhost development

docker exec rabbitmq rabbitmqctl add_user developer YOUR_DEVELOPER_PASSWORD

docker exec rabbitmq rabbitmqctl set_permissions -p development developer ".*" ".*" ".*"
```

Verify RabbitMQ connectivity.

```bash
docker exec rabbitmq rabbitmq-diagnostics ping
docker exec rabbitmq rabbitmq-diagnostics check_running
```

The RabbitMQ management dashboard is available at:

http://localhost:15672

If RabbitMQ is already configured, reuse the existing container, virtual host and credentials.

## Environment Variables

Create a `.env` file inside each microservice directory.

### API Gateway

```dotenv
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

USER_SERVICE_URL=http://localhost:3001
CAPTAIN_SERVICE_URL=http://localhost:3002
RIDE_SERVICE_URL=http://localhost:3003
```

### User Service

```dotenv
NODE_ENV=development
PORT=3001
HOST=0.0.0.0

MONGO_URI=YOUR_MONGODB_CONNECTION_STRING
MONGO_DB_NAME=uber_user

JWT_SECRET=YOUR_USER_JWT_SECRET
```

### Captain Service

```dotenv
NODE_ENV=development
PORT=3002
HOST=0.0.0.0

MONGO_URI=YOUR_MONGODB_CONNECTION_STRING
MONGO_DB_NAME=uber_captain

JWT_SECRET=YOUR_CAPTAIN_JWT_SECRET

RABBITMQ_URL=amqp://developer:YOUR_DEVELOPER_PASSWORD@localhost:5672/development
```

### Ride Service

```dotenv
NODE_ENV=development
PORT=3003
HOST=0.0.0.0

MONGO_URI=YOUR_MONGODB_CONNECTION_STRING
MONGO_DB_NAME=uber_ride

RABBITMQ_URL=amqp://developer:YOUR_DEVELOPER_PASSWORD@localhost:5672/development

USER_SERVICE_URL=http://localhost:3001
CAPTAIN_SERVICE_URL=http://localhost:3002
```

Generate independent JWT secrets for the User and Captain services.

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Never commit `.env` files, database credentials or JWT secrets to version control.

## Running the Application

Ensure MongoDB and RabbitMQ are running.

Start RabbitMQ if the container is stopped.

```bash
docker start rabbitmq
```

Start each microservice in a separate terminal.

### User Service

```bash
cd user
npm run dev
```

### Captain Service

```bash
cd captain
npm run dev
```

### Ride Service

```bash
cd ride
npm run dev
```

### API Gateway

```bash
cd gateway
npm run dev
```

The API Gateway is available at:

```text
http://localhost:3000
```

For standard startup without watch mode, use `npm start` inside each service directory.

## API Documentation

All client-facing requests are routed through the API Gateway.

### User Endpoints

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /user/register | No |
| POST | /user/login | No |
| POST | /user/logout | Session cookie |
| GET | /user/profile | User |

### Captain Endpoints

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /captain/register | No |
| POST | /captain/login | No |
| POST | /captain/logout | Session cookie |
| GET | /captain/profile | Captain |
| PATCH | /captain/toggle-availability | Captain |
| GET | /captain/new-ride | Captain |

### Ride Endpoints

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /ride/create-ride | User |
| PUT | /ride/accept-ride?rideId=ID | Captain |

### Health and Readiness Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | API Gateway health |
| GET | /user/health | User Service health |
| GET | /user/ready | User Service readiness |
| GET | /captain/health | Captain Service health |
| GET | /captain/ready | Captain Service readiness |
| GET | /ride/health | Ride Service health |
| GET | /ride/ready | Ride Service readiness |

## Sample API Requests

### Register User

```http
POST /user/register
Content-Type: application/json
```

```json
{
  "name": "Rahul Sharma",
  "email": "rahul@example.com",
  "password": "ExamplePassword123"
}
```

### Login User

```http
POST /user/login
Content-Type: application/json
```

```json
{
  "email": "rahul@example.com",
  "password": "ExamplePassword123"
}
```

### Register Captain

```http
POST /captain/register
Content-Type: application/json
```

```json
{
  "name": "Amit Kumar",
  "email": "amit@example.com",
  "password": "ExamplePassword123"
}
```

### Create Ride

```http
POST /ride/create-ride
Content-Type: application/json
```

```json
{
  "pickup": "Shivajinagar, Pune",
  "destination": "Hinjawadi, Pune"
}
```

### Accept Ride

```http
PUT /ride/accept-ride?rideId=YOUR_RIDE_ID
```

Authenticated requests require the appropriate session cookie obtained during login.

## Ride Workflow

```mermaid
sequenceDiagram
    participant U as User
    participant G as API Gateway
    participant R as Ride Service
    participant M as MongoDB
    participant Q as RabbitMQ
    participant C as Captain Service

    U->>G: Create ride
    G->>R: Forward request
    R->>R: Validate user session
    R->>M: Save pending ride
    R->>Q: Publish new-ride event
    Q->>C: Deliver ride event
    C-->>C: Notify available waiting captains
    R-->>G: Ride created
    G-->>U: Ride details

    C->>G: Captain client submits acceptance
    G->>R: Accept ride
    R->>R: Validate captain session
    R->>M: Atomically assign captain
    R->>Q: Publish ride-accepted event
    R-->>G: Ride accepted
    G-->>C: Acceptance response
```

## RabbitMQ Event Architecture

| Queue | Publisher | Consumer | Purpose |
|---|---|---|---|
| new-ride | Ride Service | Captain Service | Notify available captains |
| ride-accepted | Ride Service | Planned | Notify relevant services of ride acceptance |

The messaging implementation includes:

- Durable queues
- Persistent messages
- Publisher confirmations
- Manual message acknowledgements
- Consumer prefetch configuration
- Connection reuse
- Versioned event payloads
- Unique event identifiers

Monitor active connections:

```bash
docker exec rabbitmq rabbitmqctl list_connections user vhost state
```

Monitor queues:

```bash
docker exec rabbitmq rabbitmqctl list_queues -p development name messages consumers
```

## Ride Lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> accepted
    accepted --> started
    started --> completed
    pending --> cancelled
    accepted --> cancelled
    completed --> [*]
    cancelled --> [*]
```

Ride creation and acceptance are currently implemented in the backend code. Ride start, completion and cancellation endpoints are planned.

## Security

- Independent JWT secrets for User and Captain services
- JWT issuer and audience validation
- HTTP-only authentication cookies
- Secure cookies in production
- Bcrypt password hashing
- SHA-256 hashed token blacklisting
- Automatic blacklist expiration using MongoDB TTL indexes
- Endpoint-specific and global rate limiting
- Request payload size restrictions
- HTTP security headers
- Input validation
- Centralized error handling
- Database isolation
- Atomic ride assignment

## Scalability and Reliability

The architecture is designed to support independent service deployment and scaling.

Current reliability mechanisms include database connection pooling, publisher confirmations, durable message queues, health monitoring, graceful shutdown and atomic database updates.

Further improvements are required for distributed rate limiting, automatic RabbitMQ recovery, reliable event delivery across database and broker failures, distributed ride notifications and production security.

## Development Roadmap

### Phase 1 — Core Backend

- [x] Microservices architecture
- [x] API Gateway
- [x] User Service
- [x] Captain Service
- [x] Ride Service
- [x] RabbitMQ local configuration
- [x] Authentication and authorization
- [x] Ride creation and acceptance
- [x] Health and readiness endpoints
- [x] Graceful shutdown
- [ ] End-to-end integration testing

### Phase 2 — Ride Management

- [ ] Ride start and completion
- [ ] Ride cancellation
- [ ] User and captain ride history
- [ ] Location-based captain matching
- [ ] Fare estimation
- [ ] Google Maps integration
- [ ] Real-time location tracking
- [ ] WebSocket communication

### Phase 3 — Additional Microservices

- [ ] Payment Service
- [ ] Notification Service
- [ ] Location Service
- [ ] Rating and Review Service

### Phase 4 — Reliability and Scalability

- [ ] Redis caching
- [ ] Distributed rate limiting
- [ ] RabbitMQ automatic reconnection
- [ ] Dead-letter queues
- [ ] Event retry mechanisms
- [ ] Transactional outbox pattern
- [ ] Idempotent event processing
- [ ] Distributed tracing
- [ ] Prometheus and Grafana monitoring

### Phase 5 — DevOps and Deployment

- [ ] Dockerfiles for all microservices
- [ ] Docker Compose
- [ ] Unit and integration testing
- [ ] GitHub Actions CI/CD
- [ ] AWS deployment
- [ ] Kubernetes orchestration
- [ ] Load testing
- [ ] Horizontal scaling

## Project Status

**Active Development**

The initial backend implementation and code review are complete. RabbitMQ has been configured locally using Docker. Full microservice integration testing, containerization and production deployment are pending.

## Disclaimer

This project is developed for educational and portfolio purposes. It is inspired by ride-hailing platforms and is not affiliated with Uber Technologies, Inc.
