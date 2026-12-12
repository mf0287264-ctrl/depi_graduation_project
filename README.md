# 🏎️ HexaXotics — Automated E-Commerce Platform

## 📌 Project Overview
**HexaXotics** is a containerized, multi-service luxury car e-commerce platform built with modern DevOps and Site Reliability Engineering (SRE) practices. It combines a React/Vite storefront, four independent Node.js/Express microservices backed by **Supabase PostgreSQL**, an **HTTPS Nginx** reverse proxy, **Docker Compose** for local orchestration, **Kubernetes (k3s)** on AWS EC2, automated **Jenkins** CI/CD pipelines, and a dedicated **Prometheus & Grafana** continuous monitoring stack.

---

## 👥 Team & Acknowledgments

* **🎓 Instructor:** Mohamed Rahim

### 👥 Team Members
- **Mohammed Wael Badr**
- **Mohamed Farid Abdel Fattah Atallah**
- **Youssif Ashraf Ewais**
- **Mohammed Hussein Fahim Mohammed**
- **Mohamed Yasser Abdelrahman Abdelaziz**

---

## 🎯 Project Objectives
- **Full-Stack E-Commerce Platform:** Provide an end-to-end luxury car browsing, search, wishlist, profile, and reservation/checkout experience.
- **Zero-Downtime Deployments:** Roll out application updates cleanly across Kubernetes deployments.
- **Automated CI/CD:** Build, tag, push, deploy, and health-check microservices automatically with Jenkins.
- **Microservices Containerization:** Run every frontend, backend, and proxy component in isolated Docker containers.
- **Managed Cloud Database:** Persist users, catalog inventory, wishlists, sessions, avatars, and orders centrally in **Supabase PostgreSQL** (`hexa` schema).
- **Continuous Monitoring & SRE:** Track host, container, and service availability metrics with **Prometheus** and visualize **SLI / SLO / SLA** compliance and **Error Budget** in **Grafana**.

---

## 📦 Project Scope
- **Frontend Storefront:** React + Vite SPA served by Nginx.
- **Backend Microservices:** Four independent Node.js/Express services (`user`, `catalog`, `search`, `payment`) sharing reusable Supabase, session, password-hashing, and HTTP utilities.
- **Database & Security:** Supabase PostgreSQL (`hexa` schema) accessed via the Supabase Data API (`service_role`), Row Level Security (RLS), `scrypt` password hashing, and bearer session tokens.
- **Traffic Routing & TLS:** Nginx reverse proxy terminating HTTPS on port `443` and routing `/` and `/api/*` paths.
- **Containerization & Orchestration:** Docker Compose for local/VM stacks and Kubernetes (`k3s`) manifests (`k8s/`) for AWS EC2.
- **CI/CD Pipelines:** Automated Docker Hub image publishing and k3s rolling deployments via `Jenkinsfile`.
- **Observability & Alerting:** Isolated monitoring stack (`monitoring/`) with Prometheus, Node Exporter, cAdvisor, alert rules, and an auto-provisioned Grafana SRE Overview dashboard.

---

## 🏗️ System Architecture

### Application & Data Flow
```
                          ┌────────────────────────┐
                          │     Client / Browser   │
                          └───────────┬────────────┘
                                      │ HTTPS (Port 443 / TLS)
                                      ▼
                    ┌──────────────────────────────────┐
                    │   Nginx Reverse Proxy (Port 443) │
                    └───────┬──────────────────┬───────┘
                            │                  │
           ┌────────────────┘                  └────────────────────────┐
           │ Path: /                                                    │ Path: /api/*
           ▼                                                            ▼
┌──────────────────────┐                     ┌───────────────────────────────────────────────┐
│   React / Vite UI    │                     │              Backend Microservices            │
│  (frontend :80)      │                     │                                               │
└──────────────────────┘                     │  • /api/user-service/    ──▶ user-service:4001 │
                                             │  • /api/catalog-service/ ──▶ catalog-service:4002│
                                             │  • /api/search-service/  ──▶ search-service:4003 │
                                             │  • /api/payment-service/ ──▶ payment-service:4004│
                                             └───────────────────────┬───────────────────────┘
                                                                     │ HTTPS (Supabase Data API)
                                                                     ▼
                                                         ┌──────────────────────────┐
                                                         │   Supabase PostgreSQL    │
                                                         │      (`hexa` schema)     │
                                                         └──────────────────────────┘
```

### Observability & Monitoring Flow (`monitoring/`)
```
┌─────────────────────────┐       ┌─────────────────────────┐
│   Node Exporter (:9100) │       │     cAdvisor (:8081)    │
│  Host CPU, RAM, System  │       │ Docker Container Metrics│
└────────────┬────────────┘       └────────────┬────────────┘
             │                                 │
             └──────────────┬──────────────────┘
                            │ Scrape every 15s
                            ▼
             ┌──────────────────────────────┐
             │      Prometheus (:9090)      │
             │  TSDB + Alert Rules          │
             │  (InstanceDown, HighCPUUsage)│
             └──────────────┬───────────────┘
                            │ PromQL
                            ▼
             ┌──────────────────────────────┐
             │        Grafana (:3000)       │
             │   Simple SRE Overview Home   │
             │  (SLI / SLO / SLA & Budget)  │
             └──────────────────────────────┘
```

---

## 🧩 Microservices & Components

| Component | Port | Tech Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| **Nginx Reverse Proxy** | `443` | `nginx:alpine` | TLS termination, unified gateway for UI and `/api/*` routes (`client_max_body_size 10M`) |
| **Frontend** | `80` (internal) | React, Vite, Nginx | Luxury car storefront UI, authentication, wishlist, and checkout flow |
| **User Service** | `4001` | Node.js, Express, Supabase | Signup, login, bearer sessions, profile updates, avatar uploads, and wishlist CRUD |
| **Catalog Service** | `4002` | Node.js, Express, Supabase | Public vehicle catalog reads and admin-protected inventory management |
| **Search Service** | `4003` | Node.js, Express, Supabase | Vehicle search, make/model/price filtering, sorting, and filter statistics |
| **Payment Service** | `4004` | Node.js, Express, Supabase | Idempotent guest/user reservations, receipt verification, and optional email confirmation |
| **Supabase PostgreSQL** | Managed | PostgreSQL (`hexa` schema) | Persistent storage (`cars`, `users`, `wishlist`, `orders`, `sessions`, `avatars`) |

---

## 📁 Repository Structure

```text
.
├── backend/                     # Node.js microservices + shared Supabase/auth libs & scripts
├── docs/
│   └── supabase-ec2.md          # Supabase migration, EC2 env setup, and verification guide
├── frontend/                    # React/Vite SPA + multi-stage Dockerfile & Nginx static config
├── k8s/                         # Modular Kubernetes manifests
│   ├── 01-namespace.yaml        # hexaxotics namespace
│   ├── deployments/             # Workload deployments (backend microservices, frontend, nginx)
│   └── services/                # ClusterIP & LoadBalancer services
├── monitoring/                  # Isolated Prometheus, Node Exporter, cAdvisor & Grafana stack
│   ├── docker-compose.yml
│   ├── prometheus/
│   │   ├── prometheus.yml
│   │   └── alert.rules.yml
│   └── grafana/
│       ├── dashboards/sre-overview.json
│       └── provisioning/
├── nginx/
│   └── nginx.conf               # HTTPS (443) reverse proxy configuration
├── scripts/                     # Local development runner (dev.js)
├── supabase/migrations/         # PostgreSQL schema & RLS migration for `hexa`
├── .env.example                 # Required environment variable template
├── docker-compose.yml           # Full application stack Compose definition
└── Jenkinsfile                  # CI/CD pipeline (Build, Push, Deploy to EC2 k3s, Test)
```

---

## 🚀 Running Locally with Docker Compose

### Prerequisites
- [Docker](https://www.docker.com/) & Docker Compose installed.
- A configured **Supabase** project with the migration in [`supabase/migrations/20261212000000_integrate_hexa_services.sql`](supabase/migrations/20261212000000_integrate_hexa_services.sql) applied and `hexa` added to **Exposed schemas** (see [`docs/supabase-ec2.md`](docs/supabase-ec2.md)).

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and fill in your Supabase credentials:
```bash
cp .env.example .env
```
```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=your_publishable_key
SUPABASE_SECRET_KEY=your_service_role_secret_key
EMAIL_USER=
EMAIL_PASS=
```

### 2. Build and Start the Application Stack
```bash
docker compose --env-file .env up --build -d
```
> **Note:** On first boot, the `nginx` container automatically generates a self-signed TLS certificate in the `nginx-certs` volume for local HTTPS access.

### 3. Access the Application
- **Web Application:** `https://localhost`
- **Reverse Proxy API Routes:**
  - User Service: `https://localhost/api/user-service/`
  - Catalog Service: `https://localhost/api/catalog-service/`
  - Search Service: `https://localhost/api/search-service/`
  - Payment Service: `https://localhost/api/payment-service/`

### 4. Stop the Application Stack
```bash
docker compose down
```

---

## 📊 Continuous Monitoring & SRE Observability (`monitoring/`)

An isolated monitoring stack lives under `monitoring/` so it can run independently without modifying the application `docker-compose.yml`.

### Start the Monitoring Stack
```bash
cd monitoring
docker compose up -d
```

### Monitoring Endpoints & Services

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Grafana** | `http://localhost:3000` | Default credentials: `admin` / `admin`. Auto-provisions Prometheus datasource & sets **Simple SRE Overview (SLI / SLO / SLA)** as the home dashboard |
| **Prometheus** | `http://localhost:9090` | Scrapes `prometheus`, `node_exporter`, and `cadvisor` every `15s` |
| **Node Exporter** | `http://localhost:9100/metrics` | Host OS CPU, memory, and system metrics |
| **cAdvisor** | `http://localhost:8081/metrics` | Container resource metrics (mapped to host port `8081` to avoid conflicting with Jenkins on `8080`) |

### Included Alert Rules (`monitoring/prometheus/alert.rules.yml`)
- **`InstanceDown`** (`severity: critical`): Fires if `up == 0` for `1m`.
- **`HighCPUUsage`** (`severity: warning`): Fires if host CPU usage exceeds `85%` for `1m`.

---

## ⚙️ CI/CD & Kubernetes Deployment (AWS EC2 / k3s)

- **CI/CD (`Jenkinsfile`):**
  1. **Build:** Builds all service images with `docker compose build`.
  2. **Push** *(when `DEPLOY_TO_EC2 = true`)*: Tags and pushes images to Docker Hub (`mohamedfarid22/depi:*`).
  3. **Deploy** *(when `DEPLOY_TO_EC2 = true`)*: Pulls `dev` on EC2, updates `nginx-config` ConfigMap and `nginx-tls` Secret, applies `k8s/`, pulls updated images into `k3s`, and performs rolling restarts in namespace `hexaxotics`.
  4. **Test** *(when `DEPLOY_TO_EC2 = true`)*: Verifies readiness with `curl -fk https://$AWS_IP/api/user-service/health`.
- **Kubernetes Manifests (`k8s/`):**
  - `01-namespace.yaml`: Creates the `hexaxotics` namespace.
  - `deployments/`: Individual Deployment manifests for `user-service`, `catalog-service`, `search-service`, `payment-service` (with `/health` readiness and `/live` liveness probes reading `hexa-supabase` Secret), `frontend` (`replicas: 2`), and `nginx`.
  - `services/`: Individual Service manifests for each backend microservice, `frontend`, and the `nginx` `LoadBalancer` service on port `443`.

For complete production setup steps, see the **[Supabase and EC2 Setup Guide](docs/supabase-ec2.md)**.

---

## 📅 Project Plan (5 Weeks)

| Week | Phase / Objectives | Key Deliverables & Activities |
| :--- | :--- | :--- |
| **Week 1** | **Planning & Infrastructure Setup** | Project planning, setting up the Git repository, designing core e-commerce features (product catalog & cart), and provisioning AWS infrastructure. |
| **Week 2** | **Development & Containerization** | Developing frontend and backend microservices, containerizing the platform with Docker, and automating server configuration. |
| **Week 3** | **Kubernetes & Scaling** | Setting up the Kubernetes (`k3s`) cluster, deploying microservices, and configuring probes and scaling for traffic reliability. |
| **Week 4** | **CI/CD & Cloud Database** | Building Jenkins CI/CD pipelines, migrating persistence to Supabase PostgreSQL (`hexa` schema), and enforcing HTTPS via Nginx. |
| **Week 5** | **Monitoring, Routing & Testing** | Configuring continuous monitoring with Prometheus, Node Exporter, cAdvisor, and Grafana SRE dashboards, and completing end-to-end verification. |

---

## 🤝 Team Collaboration Workflow

### 1. Branching Strategy
- `main`: Production-ready, stable code. Direct commits to `main` should be restricted.
- `dev`: Integration branch for tested features and CI/CD deployment.
- **Feature / Task Branches:** Create a separate branch for each feature, task, or bugfix:
  ```bash
  git checkout -b feature/your-feature-name
  ```

### 2. Making & Pushing Changes
- Commit your changes locally:
  ```bash
  git add .
  git commit -m "feat: add detailed description of changes"
  ```
- Push your feature branch to GitHub:
  ```bash
  git push origin feature/your-feature-name
  ```

### 3. Merging via Pull Requests (PR)
1. Go to the GitHub repository: `https://github.com/mf0287264-ctrl/depi_graduation_project`
2. Open a **Pull Request (PR)** from your branch into `dev` or `main`.
3. Have team members review and approve the changes.
4. Merge the PR after checks pass.
