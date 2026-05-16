# 🔧 Troubleshoot Assistant — Offline-First Mobile Knowledge Base

> مساعد استكشاف الأعطال — تطبيق قاعدة معرفة يعمل بدون إنترنت، مصمم للفنيين الميدانيين الذين يحتاجون الوصول السريع للحلول التقنية في أي وقت.

A comprehensive **offline-first** troubleshooting system designed for field team members. It consists of three components: a **REST API** (Express + MongoDB), a **Mobile App** (Expo/React Native + SQLite), and an **Admin Panel** (Next.js). Data is managed through the admin panel, synced to mobile devices, and available offline via local SQLite storage with Full-Text Search (FTS5).

---

## 📐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        System Architecture                         │
├──────────────┬──────────────────────────┬───────────────────────────┤
│  Admin Panel │      REST API Server     │       Mobile App          │
│  (Next.js)   │   (Express + MongoDB)    │  (Expo + React Native)   │
│              │                          │                           │
│ • Dashboard  │  /v1/auth/*              │  • Chat-based Search UI  │
│ • Users CRUD │  /v1/admin/*             │  • Offline SQLite DB     │
│ • Issues     │  /v1/sync/*              │  • FTS5 Full-Text Search │
│ • Solutions  │                          │  • File Download & Cache │
│ • Systems │  MongoDB ◄── Mongoose    │  • Auto/Manual Sync      │
│ • Logs       │  JWT Auth + RBAC         │  • PDF/Image Viewer      │
│ • Support    │  S3/Local File Storage   │  • Support Tickets       │
└──────┬───────┴────────────┬─────────────┴─────────────┬─────────────┘
       │                    │                           │
       │    HTTP/REST        │        HTTP/REST          │
       └────────────────────┘     (Full + Delta Sync)   │
                                                        │
                                  ┌─────────────────────┘
                                  │ Local SQLite + FTS5
                                  │ Cached Images & PDFs
                                  │ Secure Token Storage
                                  └─────────────────────
```

---

## 📁 Project Structure

```
chatbot by sar/
├── api/             # Backend REST API server
│   ├── src/
│   │   ├── config/          # Environment config, DB connection, S3 config
│   │   ├── controllers/     # Route handlers (11 controllers)
│   │   ├── middleware/      # Auth, RBAC, validation, error handling, logging
│   │   ├── models/          # Mongoose schemas (10 models)
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business logic (auth, sync, upload)
│   │   ├── utils/           # JWT helpers, logger, response helpers
│   │   ├── validators/      # Zod validation schemas
│   │   └── scripts/         # Database seed script
│   └── public/uploads/      # Local file storage for uploads
│
├── app/             # Mobile App (Expo / React Native)
│   ├── app/                 # Expo Router file-based routing
│   ├── src/
│   │   ├── components/      # UI components (7 components)
│   │   ├── db/              # SQLite database, queries, FTS search
│   │   ├── hooks/           # Custom hooks (network, search)
│   │   ├── services/        # API client, auth service, secure storage
│   │   ├── store/           # Zustand state management (auth, sync, UI)
│   │   └── types/           # TypeScript interfaces
│   └── app.json             # Expo config with API URL
│
└── panel/           # Admin Panel (Next.js)
    └── src/
        ├── app/             # Next.js App Router pages
        │   ├── dashboard/   # Dashboard + management pages
        │   └── login/       # Login page
        ├── components/      # Shared components (Sidebar, SolutionsManager)
        ├── lib/             # API client with auth interceptors
        ├── store/           # Zustand auth store
        └── types/           # TypeScript interfaces
```

---

## 🗄️ Data Models (MongoDB)

### Entity Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ User : has
    Organization ||--o{ System : has
    Organization ||--o{ Tag : has
    Organization ||--o{ Issue : has
    Organization ||--o{ Solution : has
    System ||--o{ Issue : organizes
    System ||--o{ System : "parent-child"
    Issue ||--o| Solution : "has solution"
    User ||--o{ Issue : creates
    User ||--o{ Solution : creates
    User ||--o{ ActivityLog : performs
    User ||--o{ RefreshToken : authenticates
    User ||--o| System : "assigned to (technical)"

    Organization {
        ObjectId _id
        string name
        string slug
        boolean isActive
        int version
    }

    User {
        ObjectId _id
        string email
        string passwordHash
        UserRole role
        ObjectId orgId
        string firstName
        string lastName
        string idNumber
        CityCode city
        ObjectId assignedSystemId
        boolean isActive
        int version
    }

    System {
        ObjectId _id
        ObjectId orgId
        string name
        string description
        ObjectId parentId
        int sortOrder
        boolean isActive
        int version
    }

    Tag {
        ObjectId _id
        ObjectId orgId
        string name
        string color
        int version
    }

    Issue {
        ObjectId _id
        ObjectId orgId
        ObjectId systemId
        string title
        string description
        string[] keywords
        string[] symptoms
        IssuePriority priority
        int viewCount
        boolean isActive
        int version
    }

    Solution {
        ObjectId _id
        ObjectId orgId
        ObjectId issueId
        string title
        string content
        SolutionImage[] images
        SolutionAttachment[] attachments
        int estimatedTime
        SolutionDifficulty difficulty
        string[] toolsRequired
        boolean isActive
        int version
    }

    SupportTicket {
        ObjectId _id
        string fullName
        string email
        ProblemType problemType
        string message
        TicketStatus status
    }

    ActivityLog {
        ObjectId _id
        ObjectId orgId
        ObjectId userId
        string action
        string entityType
        ObjectId entityId
        string entityName
        Mixed changes
    }
```

### Enumerations

| Type | Values |
|------|--------|
| **UserRole** | `system_owner`, `teamleader`, `teammember`, `technical` |
| **CityCode** | `MB1` – `MB10`, `SD` |
| **IssuePriority** | `low`, `medium`, `high`, `urgent`, `emergency` |
| **SolutionDifficulty** | `easy`, `medium`, `hard` |
| **TicketStatus** | `open`, `in_progress`, `resolved`, `closed` |
| **ProblemType** | `forgot_password`, `update_password`, `change_email`, `system_error`, `other` |
| **AttachmentType** | `image`, `video`, `pdf`, `document` |

### Version Tracking & Soft Delete

Every core entity (`Organization`, `User`, `System`, `Tag`, `Issue`, `Solution`) implements:
- **`version: number`** — auto-incremented on each save via Mongoose `pre('save')` hooks
- **`deletedAt: Date | null`** — soft deletion, `null` = active, `Date` = soft-deleted
- **`updatedAt: Date`** — used by the delta sync mechanism to detect changes

---

## 🔐 Authentication & RBAC

### Authentication Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant MongoDB

    Client->>API: POST /v1/auth/login {email, password}
    API->>MongoDB: Find user, compare bcrypt hash
    MongoDB-->>API: User document
    API-->>Client: {accessToken (JWT 15m), refreshToken (30d)}

    Note over Client: Stores tokens securely (SecureStore on mobile, localStorage on panel)

    Client->>API: GET /v1/admin/* (Authorization: Bearer <accessToken>)
    API->>API: Verify JWT, extract user payload
    API-->>Client: Protected resource

    Client->>API: POST /v1/auth/refresh {refreshToken, deviceId}
    API->>MongoDB: Validate refresh token
    API-->>Client: New {accessToken, refreshToken}
```

### JWT Token Structure

- **Access Token**: 15-minute expiry, signed with `JWT_SECRET`
  - Payload: `{ id, email, firstName, lastName, role, orgId, assignedSystemId }`
- **Refresh Token**: 30-day expiry, signed with `REFRESH_TOKEN_SECRET`
  - Stored in MongoDB `RefreshToken` collection, bound to `deviceId`

### Role-Based Access Control (RBAC)

```
Role Hierarchy & Permissions:
┌─────────────────┬─────────┬────────────┬────────────┬───────────┐
│ Permission      │ Owner   │ Teamleader │ Technical  │ Teammember│
├─────────────────┼─────────┼────────────┼────────────┼───────────┤
│ Manage Users    │ ✅      │ ✅ (own)   │ ❌         │ ❌        │
│ Manage System │ ✅      │ ❌         │ ❌         │ ❌        │
│ CRUD Issues     │ ✅      │ ✅         │ ✅         │ ❌ (read) │
│ CRUD Solutions  │ ✅      │ ✅         │ ✅         │ ❌ (read) │
│ Upload Files    │ ✅      │ ✅         │ ✅         │ ❌        │
│ View Activity   │ ✅      │ ❌         │ ❌         │ ❌        │
│ Export Logs     │ ✅      │ ❌         │ ❌         │ ❌        │
│ Support Tickets │ ✅      │ ❌         │ ❌         │ ❌        │
│ Sync Data       │ ✅      │ ✅         │ ✅         │ ✅        │
│ Mobile Search   │ ✅      │ ✅         │ ✅         │ ✅        │
└─────────────────┴─────────┴────────────┴────────────┴───────────┘
```

**Middleware Stack** (applied to admin routes):
1. `authMiddleware` — JWT verification, user extraction
2. `requireOwner` / `requireTeamleader` / `requireTechnical` — role guards
3. `validate(schema)` — Zod request body validation
4. `activityLogger` — audit trail logging

---

## 🌐 API Reference

**Base URL:** `http://<host>:3001/v1`

### Auth Routes (`/auth`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/auth/login` | ❌ | Login with email + password |
| `POST` | `/auth/refresh` | ❌ | Refresh access token |
| `POST` | `/auth/logout` | ❌ | Logout (invalidate refresh token) |
| `POST` | `/auth/support` | ❌ | Create support ticket (public) |
| `GET`  | `/auth/me` | ✅ | Get current user profile |

### Admin Routes (`/admin`)

#### Analytics & Dashboard
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/analytics/stats` | Auth | Dashboard statistics |
| `GET`  | `/admin/analytics/issues-by-priority` | Auth | Issues grouped by priority |
| `GET`  | `/admin/analytics/issues-by-system` | Auth | Issues grouped by system |
| `GET`  | `/admin/analytics/recent-activity` | Auth | Recent activity feed |
| `POST` | `/admin/analytics/track-search` | Auth | Track search terms |
| `POST` | `/admin/analytics/track-view/:id` | Auth | Track issue views |
| `GET`  | `/admin/analytics/top-issues` | Auth | Most viewed issues |
| `GET`  | `/admin/analytics/top-keywords` | Auth | Most searched keywords |
| `GET`  | `/admin/analytics/system-stats` | Auth | System-level stats |

#### Users Management
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/users` | Teamleader+ | List all users (paginated) |
| `GET`  | `/admin/users/my-teammembers` | Teamleader | List teammembers created by current teamleader |
| `GET`  | `/admin/users/:id` | Teamleader+ | Get single user |
| `POST` | `/admin/users` | Teamleader+ | Create user |
| `PUT`  | `/admin/users/:id` | Teamleader+ | Update user |
| `DELETE`| `/admin/users/:id` | Teamleader+ | Soft delete user |

#### Systems
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/systems` | Owner | List systems |
| `GET`  | `/admin/systems/:id` | Owner | Get single system |
| `POST` | `/admin/systems` | Owner | Create system |
| `PUT`  | `/admin/systems/:id` | Owner | Update system |
| `DELETE`| `/admin/systems/:id` | Owner | Soft delete system |

#### Issues
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/issues` | Auth | List all issues (paginated) |
| `GET`  | `/admin/issues/:id` | Auth | Get single issue |
| `POST` | `/admin/issues` | Technical+ | Create issue |
| `PUT`  | `/admin/issues/:id` | Technical+ | Update issue |
| `DELETE`| `/admin/issues/:id` | Technical+ | Soft delete issue |

#### Solutions & Attachments
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/solutions` | Auth | List all solutions |
| `GET`  | `/admin/solutions/:id` | Auth | Get single solution |
| `POST` | `/admin/solutions` | Technical+ | Create solution |
| `PUT`  | `/admin/solutions/:id` | Technical+ | Update solution |
| `DELETE`| `/admin/solutions/:id` | Technical+ | Soft delete solution |
| `POST` | `/admin/solutions/:id/images` | Technical+ | Upload images (max 10, 5MB each) |
| `DELETE`| `/admin/solutions/:id/images/:imageId` | Technical+ | Delete image |
| `POST` | `/admin/solutions/:id/attachments` | Technical+ | Upload files (PDF, images) |
| `DELETE`| `/admin/solutions/:id/attachments/:attachmentId` | Technical+ | Delete attachment |

#### Activity Logs & Support
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/admin/logs` | Owner | List activity logs |
| `GET`  | `/admin/logs/export` | Owner | Export logs as CSV |
| `POST` | `/admin/logs/email` | Owner | Email logs |
| `GET`  | `/admin/support` | Owner | List support tickets |
| `PATCH`| `/admin/support/:id` | Owner | Update ticket status |
| `DELETE`| `/admin/support/:id` | Owner | Delete ticket |

### Sync Routes (`/sync`)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| `GET`  | `/sync/full` | Teammember+ | Full data sync (all systems, issues, solutions) |
| `GET`  | `/sync/delta?since=<ISO-timestamp>` | Teammember+ | Delta sync (changes since timestamp) |
| `GET`  | `/sync/images` | Teammember+ | Get all solution image metadata |

---

## 📱 Mobile App Architecture

### Tech Stack
- **Framework**: Expo SDK 54 / React Native 0.81
- **Routing**: Expo Router (file-based)
- **State**: Zustand
- **Local DB**: expo-sqlite (SQLite with WAL mode)
- **Search**: FTS5 (Full-Text Search 5)
- **Storage**: expo-file-system (images, PDFs), expo-secure-store (tokens)
- **HTTP**: Axios with token refresh interceptors
- **UI**: React Native core components + Gesture Handler + Reanimated

### SQLite Schema

```sql
-- User profile (single row — currently logged-in user)
user_profile (id, email, first_name, last_name, role, org_id, id_number, last_sync_at)

-- Systems (hierarchical via parent_id)
systems (id, org_id, name, description, parent_id, sort_order, is_active, version, updated_at, deleted_at)

-- Tags
tags (id, org_id, name, color, version, updated_at, deleted_at)

-- Issues (searchable)
issues (id, org_id, system_id, title, description, keywords [JSON], tag_ids [JSON],
        symptoms [JSON], priority, is_active, version, updated_at, deleted_at)

-- Solutions (with embedded JSON for images/attachments)
solutions (id, org_id, issue_id, title, content, images [JSON], attachments [JSON],
           estimated_time, difficulty, tools_required [JSON], is_active, version, updated_at, deleted_at)

-- FTS5 Virtual Table for Search
issues_fts (id UNINDEXED, title, description, keywords, symptoms)

-- Cached image tracking
cached_images (id, remote_url, local_path, solution_id, file_size, downloaded_at)

-- Sync metadata (key-value store for sync timestamps)
sync_metadata (key, value)
```

### Search System

The app implements a multi-layered search with scoring:

```mermaid
flowchart TD
    A["User types query"] --> B["normalizeQuery() — lowercase, remove specials"]
    B --> C["tokenize() — split & filter stop words"]
    C --> D{"FTS5 Search"}
    D -->|Results found| E["BM25 ranking"]
    D -->|No results| F["Fallback: LIKE search"]
    E --> G["Hybrid Scoring"]
    F --> G
    G --> H["Score = FTS(0.5) + Keywords(0.3) + Symptoms(0.2)"]
    H --> I["Sort by score, return top 10"]
```

### Sync Strategy

```mermaid
sequenceDiagram
    participant App
    participant SQLite
    participant API

    Note over App: App Launch
    App->>SQLite: getSyncMetadata('last_sync_at')

    alt First time (no sync data)
        App->>API: GET /sync/full
        API-->>App: All systems, tags, issues, solutions + syncedAt
        App->>SQLite: INSERT OR REPLACE all data
        App->>App: downloadImages() — save to documentDirectory/images/
        App->>App: downloadAttachments() — save to documentDirectory/documents/
        App->>SQLite: setSyncMetadata('last_sync_at', syncedAt)
    else Has previous sync
        App->>API: GET /sync/delta?since=<lastSync>
        API-->>App: Changed data + deletions + syncedAt
        App->>SQLite: Process deletions first
        App->>SQLite: UPSERT changed data
        App->>App: downloadImages() + downloadAttachments()
        App->>SQLite: setSyncMetadata('last_sync_at', syncedAt)
    end

    Note over App: Auto-sync: 5-minute cooldown between attempts
```

### File Download & Offline Access

During sync, all images and attachments are downloaded locally:
- **Images** → `documentDirectory/images/{solutionId}_{order}_{hash}.jpg`
- **Attachments** → `documentDirectory/documents/{solutionId}_{attachmentId}_{filename}`

The `IssueDetailView` component checks for local files first:
```
Display Priority: Local file path → Remote URL (fallback)
```

URL rewriting via `toDownloadUrl()` ensures all download URLs point to the correct API server (e.g., `192.168.1.103:3001`) regardless of how they're stored in the database.

### Components

| Component | Description |
|-----------|-------------|
| `ChatInput` | Chat-style search input with microphone icon |
| `IssueCard` | Issue preview card with priority badge and keyword chips |
| `IssueDetailView` | Full issue + solution view with images, attachments, PDF viewer |
| `MainHeader` | App header with sync status indicator |
| `OfflineBanner` | Yellow banner when device is offline |
| `SideMenu` | Slide-out navigation drawer with sync controls and profile |
| `SolutionImageView` | Image viewer with fullscreen preview |
| `AttachmentItem` | Attachment card with PDF viewer and share functionality |

### Stores (Zustand)

| Store | State | Description |
|-------|-------|-------------|
| `authStore` | `user`, `isAuthenticated` | Current user session |
| `syncStore` | `isSyncing`, `syncProgress`, `lastSyncAt`, `syncError` | Sync status, full/delta sync, file downloads |
| `uiStore` | `sideMenuOpen` | UI state |

---

## 🖥️ Admin Panel Architecture

### Tech Stack
- **Framework**: Next.js 16 (App Router)
- **Styling**: TailwindCSS 4
- **State**: Zustand
- **HTTP**: Axios with JWT refresh interceptors
- **Icons**: Lucide React

### Dashboard Pages

| Page | Route | Description |
|------|-------|-------------|
| Dashboard | `/dashboard` | Statistics, charts, recent activity |
| Users | `/dashboard/users` | User management (CRUD) |
| Systems | `/dashboard/systems` | System management |
| Issues | `/dashboard/issues` | Issue management with search |
| Solutions | `/dashboard/solutions` | Solution management (inline via `SolutionsManager`) |
| Logs | `/dashboard/logs` | Activity logs with export |
| Support | `/dashboard/support` | Support ticket management |
| Settings | `/dashboard/settings` | Application settings |

### Key Components

| Component | Description |
|-----------|-------------|
| `DashboardLayout` | Wraps dashboard pages with sidebar |
| `Sidebar` | Navigation sidebar with role-based menu items |
| `SolutionsManager` | Inline solution editor with file upload/delete, shown within issue details |

---

## 📡 File Upload & Storage

### Storage Providers

The API supports two storage backends (configured via `STORAGE_PROVIDER`):

| Provider | Config | Description |
|----------|--------|-------------|
| `local` | Default | Files stored in `api/public/uploads/solutions/{orgId}/{solutionId}/` |
| `s3` | Requires S3 env vars | Files uploaded to S3/R2-compatible storage |

### Upload Flow

```mermaid
flowchart LR
    A["Admin uploads file"] --> B["Multer middleware\n(memory storage, 5MB limit)"]
    B --> C{"STORAGE_PROVIDER"}
    C -->|local| D["Save to public/uploads/\nReturn relative path: /uploads/..."]
    C -->|s3| E["Upload to S3 bucket\nReturn S3 URL"]
    D --> F["Store URL in Solution document"]
    E --> F
```

### Supported File Types
- Images: `image/jpeg`, `image/png`, `image/gif`, `image/webp`
- Documents: `application/pdf`
- Max file size: **5 MB**
- Max files per upload: **10**

### URL Resolution

File URLs are stored as **relative paths** (`/uploads/solutions/...`) in MongoDB. They are resolved to absolute URLs at two points:

1. **Sync API** (`sync.service.ts`): `toAbsoluteUrl()` converts to `{API_URL}/uploads/...`
2. **Mobile App** (`syncStore.ts`): `toDownloadUrl()` rewrites to `{API_BASE_URL}/uploads/...`
3. **Admin Panel** (`api.ts`): `getFileUrl()` converts to `{API_BASE}/uploads/...`

---

## ⚙️ Environment Configuration

### API (`api/.env`)

```env
# Server
NODE_ENV=development
PORT=3001
API_URL=http://192.168.1.107:3001    # ← Public-facing URL for file downloads

# Database
MONGODB_URI=mongodb://localhost:27017/troubleshoot

# JWT (minimum 32 characters each)
JWT_SECRET=your-32-character-minimum-jwt-secret-key-here
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=your-32-character-minimum-refresh-token-secret
REFRESH_TOKEN_EXPIRES_IN=30d

# Storage
STORAGE_PROVIDER=local               # 'local' or 's3'
# S3_BUCKET=your-bucket
# S3_REGION=us-east-1
# S3_ACCESS_KEY=your-access-key
# S3_SECRET_KEY=your-secret-key
# S3_ENDPOINT=https://your-r2-endpoint

# Security
CORS_ORIGINS=http://localhost:3000,http://localhost:8081
RATE_LIMIT_WINDOW_MS=900000          # 15 minutes
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info                       # trace|debug|info|warn|error|fatal
```

### Mobile App (`app/app.json`)

```json
{
  "expo": {
    "extra": {
      "apiUrl": "http://192.168.1.107:3001/v1"
    }
  }
}
```

### Admin Panel (`panel/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/v1
```

> **⚠️ Important:** The mobile app's `apiUrl` must point to the server's **LAN IP** (not `localhost`), since the mobile device is a separate device on the network.

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** ≥ 20.0.0
- **MongoDB** (local or Atlas)
- **Expo CLI** (`npm install -g expo-cli`)
- **Expo Go** app on your mobile device (for development)

### 1. API Server

```bash
cd api
npm install
cp .env.example .env       # Configure your environment variables
npm run seed               # (Optional) Seed initial data
npm run dev                # Starts on http://localhost:3001
```

### 2. Admin Panel

```bash
cd panel
npm install
npm run dev                # Starts on http://localhost:3000
```

### 3. Mobile App

```bash
cd app
npm install
npx expo start -c          # Starts Expo dev server
```

Scan the QR code with Expo Go on your mobile device.

### Network Setup (Development)

For the mobile app to communicate with the API:
1. Find your computer's **LAN IP** (e.g., `192.168.1.103`)
2. Set `API_URL=http://<LAN_IP>:3001` in `api/.env`
3. Set `"apiUrl": "http://<LAN_IP>:3001/v1"` in `app/app.json`
4. Ensure your firewall allows port `3001`

---

## 🔒 Security Features

| Feature | Implementation |
|---------|---------------|
| **Password Hashing** | bcrypt with 12 salt rounds |
| **JWT Authentication** | Short-lived access tokens (15m) + long-lived refresh tokens (30d) |
| **RBAC** | Role-checked at middleware level before controller execution |
| **Input Validation** | Zod schemas on all endpoints |
| **Rate Limiting** | express-rate-limit (100 req / 15 min) |
| **CORS** | Configurable allowed origins |
| **Helmet** | Security headers via helmet middleware |
| **Soft Delete** | Data is never physically deleted, only marked with `deletedAt` |
| **Activity Logging** | All CRUD operations logged with user, IP, user-agent, and changes |
| **Secure Token Storage** | Mobile: expo-secure-store; Panel: localStorage |

---

## 🧪 Tech Stack Summary

### Backend API
| Technology | Version | Purpose |
|------------|---------|---------|
| Express | 5.2 | HTTP framework |
| Mongoose | 9.1 | MongoDB ODM |
| Zod | 4.3 | Schema validation |
| jsonwebtoken | 9.0 | JWT auth |
| bcrypt | 6.0 | Password hashing |
| multer | 2.0 | File upload |
| @aws-sdk/client-s3 | 3.983 | S3/R2 storage |
| pino | 10.3 | Structured logging |
| helmet | 8.1 | Security headers |
| express-rate-limit | 8.2 | Rate limiting |
| json2csv | 6.0 | Log export |
| tsx | 4.21 | TypeScript execution |

### Mobile App
| Technology | Version | Purpose |
|------------|---------|---------|
| Expo | 54.0 | Development framework |
| React Native | 0.81 | Mobile UI |
| expo-sqlite | 16.0 | Local SQLite database |
| expo-router | 6.0 | File-based routing |
| expo-file-system | 19.0 | File download & caching |
| expo-secure-store | 15.0 | Secure token storage |
| expo-sharing | 14.0 | File sharing |
| react-native-webview | 13.15 | PDF viewer |
| react-native-reanimated | 4.1 | Animations |
| zustand | 5.0 | State management |
| axios | 1.13 | HTTP client |
| @react-native-community/netinfo | 11.4 | Network detection |

### Admin Panel
| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 16.1 | React framework |
| React | 19.2 | UI library |
| TailwindCSS | 4.0 | Styling |
| Zustand | 5.0 | State management |
| Axios | 1.13 | HTTP client |
| Lucide React | 0.563 | Icons |

---

## 📝 Middleware Pipeline

Every API request goes through this middleware stack:

```
Request
  │
  ├── helmet()              — Security headers
  ├── cors()                — CORS handling
  ├── express.json()        — Body parsing (10KB limit)
  ├── express.static()      — Serve uploaded files from /uploads
  ├── rate-limit            — Rate limiting (100 req/15min)
  ├── pino-http             — Request logging
  │
  ├── [Auth Routes]         — /v1/auth/*
  │     └── validate()      — Zod schema validation
  │
  ├── [Admin Routes]        — /v1/admin/*
  │     ├── authMiddleware   — JWT verification
  │     ├── analytics routes — No activity logging
  │     ├── activityLogger   — Audit trail (after analytics)
  │     ├── requireRole()    — RBAC check
  │     ├── validate()       — Zod schema validation
  │     └── controller       — Business logic
  │
  ├── [Sync Routes]         — /v1/sync/*
  │     ├── authMiddleware   — JWT verification
  │     └── requireRole      — Must be teammember+
  │
  └── errorMiddleware       — Global error handler
```

---

## 📊 Activity Logging

All mutating operations (create, update, delete) on Issues, Solutions, Systems, and Users are automatically logged via `activityLogger` middleware:

```json
{
  "orgId": "ObjectId",
  "userId": "ObjectId",
  "userEmail": "user@example.com",
  "action": "create | update | delete",
  "entityType": "issue | solution | system | user | organization",
  "entityId": "ObjectId",
  "entityName": "Entity Title",
  "changes": { "field": { "old": "...", "new": "..." } },
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0...",
  "timestamp": "2026-02-15T00:00:00Z"
}
```

Logs can be **viewed**, **filtered**, and **exported as CSV** from the admin panel.

---

## 📋 License

ISC
