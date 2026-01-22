# Work & Schedule Management System - Backend

A comprehensive NestJS backend system for Gò Nổi Commune Party Committee's administrative task and schedule management.

## 🚀 Features

- **Authentication & Authorization**: JWT-based auth with role-based access control (ADMIN/USER)
- **User Management**: Complete user CRUD with admin privileges
- **Schedule Management**: Create, update, and manage schedules with participants
- **Notifications**: Firebase Cloud Messaging for real-time notifications
- **Security**: Secure password reset with PIN/OTP verification
- **Audit Logging**: Immutable audit trail for all important operations
- **Automated Reminders**: Cron-based schedule notifications

## 🛠️ Tech Stack

- **Framework**: NestJS
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: JWT with Passport
- **Notifications**: Firebase Cloud Messaging
- **Validation**: class-validator & class-transformer
- **Security**: bcrypt for password hashing
- **Scheduling**: @nestjs/schedule for cron jobs

## 📁 Project Structure

```
src/
├── auth/                 # Authentication module
│   ├── guards/          # JWT & Role guards
│   ├── decorators/      # Custom decorators
│   └── strategies/      # Passport strategies
├── users/               # User management
├── schedules/           # Schedule management
├── notifications/       # FCM integration
├── audit-log/          # Audit logging
├── cron/               # Scheduled tasks
├── prisma/             # Database service
└── config/             # Configuration
```

## 🚦 Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 12+
- Firebase project (for FCM)

### Installation

1. **Clone and install dependencies**

   ```bash
   npm install
   ```

2. **Set up environment variables**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` with your configuration:

   ```env
   # Database
   DATABASE_URL="postgresql://username:password@localhost:5432/qlworks_db"

   # JWT
   JWT_SECRET=your-super-secret-jwt-key
   JWT_EXPIRES_IN=24h

   # Firebase (for notifications)
   FIREBASE_PROJECT_ID=your-project-id
   FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY\n-----END PRIVATE KEY-----\n"
   FIREBASE_CLIENT_EMAIL=firebase-adminsdk@your-project.iam.gserviceaccount.com

   # Email (for OTP)
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-email@gmail.com
   SMTP_PASSWORD=your-app-password
   ```

3. **Set up database**

   ```bash
   npx prisma migrate dev --name init
   npx prisma generate
   ```

4. **Start the application**
   ```bash
   npm run start:dev
   ```

The API will be available at `http://localhost:3000/api`

## 📝 API Documentation

### Authentication Endpoints

| Method | Endpoint                       | Description                   | Access        |
| ------ | ------------------------------ | ----------------------------- | ------------- |
| POST   | `/auth/login`                  | User login                    | Public        |
| PATCH  | `/auth/change-password`        | Change user password          | Authenticated |
| POST   | `/auth/set-admin-pin`          | Set admin PIN                 | Admin only    |
| POST   | `/auth/reset-password/:userId` | Reset user password           | Admin only    |
| POST   | `/auth/generate-otp`           | Generate OTP for PIN recovery | Public        |
| POST   | `/auth/verify-otp`             | Verify OTP                    | Public        |

### User Management

| Method | Endpoint            | Description              | Access          |
| ------ | ------------------- | ------------------------ | --------------- |
| GET    | `/users`            | List all users           | Admin only      |
| POST   | `/users`            | Create new user          | Admin only      |
| GET    | `/users/:id`        | Get user details         | Self or Admin   |
| PATCH  | `/users/:id`        | Update user              | Self or Admin   |
| PATCH  | `/users/:id/status` | Activate/deactivate user | Admin only      |
| GET    | `/users/timetable`  | Get weekly timetable     | Based on params |

### Schedule Management

| Method | Endpoint              | Description            | Access              |
| ------ | --------------------- | ---------------------- | ------------------- |
| GET    | `/schedules`          | List user's schedules  | Authenticated       |
| POST   | `/schedules`          | Create new schedule    | Authenticated       |
| GET    | `/schedules/upcoming` | Get upcoming schedules | Authenticated       |
| GET    | `/schedules/:id`      | Get schedule details   | Creator/Participant |
| PATCH  | `/schedules/:id`      | Update schedule        | Creator or Admin    |
| DELETE | `/schedules/:id`      | Delete schedule        | Creator or Admin    |

### Notifications

| Method | Endpoint                                  | Description               | Access        |
| ------ | ----------------------------------------- | ------------------------- | ------------- |
| POST   | `/notifications/register-device`          | Register FCM token        | Authenticated |
| DELETE | `/notifications/unregister-device/:token` | Unregister device         | Authenticated |
| GET    | `/notifications/devices`                  | List user devices         | Authenticated |
| POST   | `/notifications/send`                     | Send custom notification  | Admin only    |
| GET    | `/notifications/pending`                  | Get pending notifications | Admin only    |

### Audit Logs

| Method | Endpoint                | Description              | Access        |
| ------ | ----------------------- | ------------------------ | ------------- |
| GET    | `/audit-log`            | List audit logs          | Admin only    |
| GET    | `/audit-log/stats`      | Get audit statistics     | Admin only    |
| GET    | `/audit-log/entity/:id` | Get entity audit history | Admin only    |
| GET    | `/audit-log/user/:id`   | Get user activity        | Self or Admin |

## 🔐 Security Features

### Authentication Flow

1. User logs in with email/password
2. JWT token issued with user claims
3. Token required for all protected endpoints
4. Role-based access control enforced

### Password Reset Process

1. **Admin PIN Method**: Admin enters PIN to reset any user's password
2. **OTP Method**: If PIN is locked, admin can use email OTP
3. **Self Password Change**: Users can change their own password

### Audit Trail

- All important operations logged immutably
- Tracks: CREATE, UPDATE, DELETE actions
- Stores: old values, new values, performer, timestamp
- Admin-only access to audit logs

## 📊 Database Schema

### Key Models

- **Users**: Authentication and profile data
- **AdminPins**: Secure PIN storage for admins
- **Schedules**: Event/task scheduling
- **ScheduleParticipants**: Many-to-many user-schedule relationship
- **ScheduleNotifications**: Reminder configuration
- **UserDevices**: FCM token management
- **AuditLogs**: Immutable audit trail

## 🔄 Automated Tasks

### Notification Cron Job (Every Minute)

- Checks for pending schedule notifications
- Sends FCM messages to participants
- Marks notifications as sent

### Cleanup Jobs

- **Hourly**: Remove expired OTP codes
- **Daily**: Archive old audit logs (configurable retention)

## 🚀 Deployment

### Production Setup

1. **Environment Configuration**

   ```bash
   NODE_ENV=production
   DATABASE_URL=your-production-db-url
   JWT_SECRET=secure-production-secret
   ```

2. **Database Migration**

   ```bash
   npx prisma migrate deploy
   ```

3. **Build & Start**
   ```bash
   npm run build
   npm run start:prod
   ```

### Docker Deployment

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npx prisma generate
RUN npm run build
EXPOSE 3000
CMD ["npm", "run", "start:prod"]
```

## 🔧 Development

### Available Scripts

- `npm run start:dev` - Development mode with hot reload
- `npm run start:debug` - Debug mode
- `npm run test` - Run unit tests
- `npm run test:e2e` - Run end-to-end tests
- `npm run lint` - Lint code

### Code Style

- ESLint + Prettier configured
- Follows NestJS conventions
- TypeScript strict mode enabled

## 📱 Frontend Integration

Expected frontend features:

- React PWA with JWT authentication
- Role-based UI components
- Real-time notifications via FCM
- Schedule creation and management
- User profile management

## 🤝 Contributing

1. Follow NestJS conventions
2. Write tests for new features
3. Update documentation
4. Ensure audit logging for data changes

## 📄 License

This project is licensed under the MIT License.
