# ChatSpace - Real-Time Messaging Application

## Overview

ChatSpace is a real-time messaging application that enables users to communicate instantly through WebSocket connections. The application features a modern chat interface with online user presence, message history, and secure authentication via Replit Auth. Built with React on the frontend and Express on the backend, it uses PostgreSQL for data persistence and WebSocket for real-time bidirectional communication.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework & Build Tool**
- React 18 with TypeScript for type-safe component development
- Vite as the build tool and development server for fast HMR (Hot Module Replacement)
- Wouter for lightweight client-side routing

**UI Component Strategy**
- shadcn/ui component library built on Radix UI primitives provides accessible, customizable components
- Tailwind CSS for utility-first styling with custom design tokens
- Design system follows Material Design principles with influences from Discord, Slack, and Telegram
- Custom color system supporting light/dark themes via CSS variables

**State Management**
- TanStack Query (React Query) for server state management and caching
- Local component state with React hooks for UI state
- Custom WebSocket hook (`useWebSocket`) manages real-time connection state

**Real-Time Communication**
- WebSocket client connects to `/ws` endpoint
- Automatic reconnection logic on connection loss
- Message and user presence updates are pushed from server

### Backend Architecture

**Server Framework**
- Express.js with TypeScript for the HTTP server and API routes
- Native Node.js HTTP server wrapped by Express, shared with WebSocket server
- Session-based authentication using `express-session` with PostgreSQL storage

**API Design**
- RESTful endpoints under `/api` namespace
- Authentication endpoints: `/api/auth/user`, `/api/login`, `/api/logout`
- WebSocket endpoint at `/ws` for real-time messaging

**WebSocket Server**
- ws library for WebSocket protocol implementation
- Server maintains a Map of connected clients with user information
- Broadcasts messages and user presence to all connected clients
- Authentication required before accepting WebSocket messages

**Authentication & Authorization**
- Replit Auth (OpenID Connect) for user authentication
- Passport.js with OpenID Client strategy
- Session cookies with HTTP-only and secure flags
- Mandatory authentication check on protected routes via `isAuthenticated` middleware

### Data Storage

**Database**
- PostgreSQL database (Neon serverless) for persistence
- Drizzle ORM for type-safe database queries and schema management
- Connection pooling via `@neondatabase/serverless`

**Schema Design**
- `users` table: Stores user profiles (id, email, firstName, lastName, profileImageUrl, timestamps)
- `messages` table: Chat message history (id, content, senderId, createdAt)
- `sessions` table: Server-side session storage for authentication (required by Replit Auth)

**Data Access Pattern**
- Storage abstraction layer (`IStorage` interface) in `server/storage.ts`
- `DatabaseStorage` implementation handles all database operations
- User upsert on login to sync Replit Auth profile data
- Message history loaded on WebSocket connection

### External Dependencies

**Third-Party Services**
- **Replit Auth**: OpenID Connect authentication provider for user login/logout
- **Neon Database**: Serverless PostgreSQL hosting with connection pooling via WebSocket
- **Google Fonts CDN**: Inter font family for typography

**Key NPM Packages**
- **UI & Styling**: `@radix-ui/*` components, `tailwindcss`, `class-variance-authority`, `clsx`
- **Data Fetching**: `@tanstack/react-query` for async state management
- **Forms**: `react-hook-form`, `@hookform/resolvers`, `zod` for validation
- **Authentication**: `passport`, `passport-local`, `openid-client`, `express-session`, `connect-pg-simple`
- **Database**: `drizzle-orm`, `drizzle-zod`, `@neondatabase/serverless`
- **Real-Time**: `ws` (WebSocket library)
- **Utilities**: `date-fns`, `nanoid`, `zod-validation-error`

**Build & Development**
- Vite plugins for development: runtime error overlay, Replit-specific tooling
- esbuild for server-side bundling
- tsx for TypeScript execution in development