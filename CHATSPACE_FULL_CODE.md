# ChatSpace - Complete Source Code

This document contains all the source code for the ChatSpace real-time messaging application.

---

## Table of Contents

1. [Database Schema](#database-schema)
2. [Server Code](#server-code)
   - [Database Connection](#database-connection)
   - [Storage Layer](#storage-layer)
   - [Authentication](#authentication)
   - [Routes & WebSocket](#routes--websocket)
   - [Server Entry Point](#server-entry-point)
3. [Client Code](#client-code)
   - [Entry Point](#entry-point)
   - [App Component](#app-component)
   - [Hooks](#hooks)
   - [Pages](#pages)
   - [Components](#components)
   - [Query Client](#query-client)
4. [Styling](#styling)
5. [HTML Template](#html-template)

---

## Database Schema

**File: `shared/schema.ts`**

```typescript
import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table - mandatory for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table - mandatory for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Messages table for chat history
export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  content: text("content").notNull(),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMessageSchema = createInsertSchema(messages).pick({
  content: true,
  senderId: true,
});

export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;
```

---

## Server Code

### Database Connection

**File: `server/db.ts`**

```typescript
import { drizzle } from "drizzle-orm/neon-serverless";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set. Did you forget to provision a database?");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);
```

### Storage Layer

**File: `server/storage.ts`**

```typescript
import {
  users,
  messages,
  type User,
  type UpsertUser,
  type Message,
  type InsertMessage,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  // User operations - mandatory for Replit Auth
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  
  // Message operations
  createMessage(message: InsertMessage): Promise<Message>;
  getRecentMessages(limit?: number): Promise<(Message & { sender: User })[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async createMessage(messageData: InsertMessage): Promise<Message> {
    const [message] = await db
      .insert(messages)
      .values(messageData)
      .returning();
    return message;
  }

  async getRecentMessages(limit: number = 50): Promise<(Message & { sender: User })[]> {
    const result = await db
      .select({
        id: messages.id,
        content: messages.content,
        senderId: messages.senderId,
        createdAt: messages.createdAt,
        sender: users,
      })
      .from(messages)
      .leftJoin(users, eq(messages.senderId, users.id))
      .orderBy(desc(messages.createdAt))
      .limit(limit);

    return result
      .filter((r) => r.sender !== null)
      .map((r) => ({
        id: r.id,
        content: r.content,
        senderId: r.senderId,
        createdAt: r.createdAt,
        sender: r.sender!,
      }))
      .reverse();
  }
}

export const storage = new DatabaseStorage();
```

### Authentication

**File: `server/replitAuth.ts`**

```typescript
import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";

import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";

const getOidcConfig = memoize(
  async () => {
    return await client.discovery(
      new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
      process.env.REPL_ID!
    );
  },
  { maxAge: 3600 * 1000 }
);

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });
  return session({
    secret: process.env.SESSION_SECRET!,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: true,
      maxAge: sessionTtl,
    },
  });
}

function updateUserSession(
  user: any,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers
) {
  user.claims = tokens.claims();
  user.access_token = tokens.access_token;
  user.refresh_token = tokens.refresh_token;
  user.expires_at = user.claims?.exp;
}

async function upsertUser(claims: any) {
  await storage.upsertUser({
    id: claims["sub"],
    email: claims["email"],
    firstName: claims["first_name"],
    lastName: claims["last_name"],
    profileImageUrl: claims["profile_image_url"],
  });
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  const config = await getOidcConfig();

  const verify: VerifyFunction = async (
    tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
    verified: passport.AuthenticateCallback
  ) => {
    const user = {};
    updateUserSession(user, tokens);
    await upsertUser(tokens.claims());
    verified(null, user);
  };

  const registeredStrategies = new Set<string>();

  const ensureStrategy = (domain: string) => {
    const strategyName = `replitauth:${domain}`;
    if (!registeredStrategies.has(strategyName)) {
      const strategy = new Strategy(
        {
          name: strategyName,
          config,
          scope: "openid email profile offline_access",
          callbackURL: `https://${domain}/api/callback`,
        },
        verify,
      );
      passport.use(strategy);
      registeredStrategies.add(strategyName);
    }
  };

  passport.serializeUser((user: Express.User, cb) => cb(null, user));
  passport.deserializeUser((user: Express.User, cb) => cb(null, user));

  app.get("/api/login", (req, res, next) => {
    ensureStrategy(req.hostname);
    passport.authenticate(`replitauth:${req.hostname}`, {
      prompt: "login consent",
      scope: ["openid", "email", "profile", "offline_access"],
    })(req, res, next);
  });

  app.get("/api/callback", (req, res, next) => {
    ensureStrategy(req.hostname);
    passport.authenticate(`replitauth:${req.hostname}`, {
      successReturnToOrRedirect: "/",
      failureRedirect: "/api/login",
    })(req, res, next);
  });

  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: `${req.protocol}://${req.hostname}`,
        }).href
      );
    });
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  const user = req.user as any;

  if (!req.isAuthenticated() || !user.expires_at) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const now = Math.floor(Date.now() / 1000);
  if (now <= user.expires_at) {
    return next();
  }

  const refreshToken = user.refresh_token;
  if (!refreshToken) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const config = await getOidcConfig();
    const tokenResponse = await client.refreshTokenGrant(config, refreshToken);
    updateUserSession(user, tokenResponse);
    return next();
  } catch (error) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }
};
```

### Routes & WebSocket

**File: `server/routes.ts`**

```typescript
import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import type { User } from "@shared/schema";

interface ConnectedClient {
  ws: WebSocket;
  user: User;
}

const connectedClients = new Map<string, ConnectedClient>();

function broadcastMessage(type: string, data: any) {
  const message = JSON.stringify({ type, data });
  connectedClients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  });
}

function broadcastOnlineUsers() {
  const onlineUsers = Array.from(connectedClients.values()).map((c) => ({
    id: c.user.id,
    username: c.user.firstName || c.user.email || "Anonymous",
    avatarUrl: c.user.profileImageUrl || undefined,
    isOnline: true,
  }));
  broadcastMessage("users", onlineUsers);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get("/api/auth/user", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Messages API
  app.get("/api/messages", isAuthenticated, async (req, res) => {
    try {
      const messages = await storage.getRecentMessages(100);
      res.json(messages);
    } catch (error) {
      console.error("Error fetching messages:", error);
      res.status(500).json({ message: "Failed to fetch messages" });
    }
  });

  // WebSocket server on distinct path
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", async (ws, req) => {
    let currentUser: User | null = null;

    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === "auth") {
          // Authenticate user via userId
          const user = await storage.getUser(message.userId);
          if (user) {
            currentUser = user;
            connectedClients.set(user.id, { ws, user });
            
            // Send existing messages to the newly connected user
            const recentMessages = await storage.getRecentMessages(100);
            ws.send(JSON.stringify({ 
              type: "messages", 
              data: recentMessages.map(m => ({
                id: m.id,
                content: m.content,
                senderId: m.senderId,
                senderName: m.sender.firstName || m.sender.email || "Anonymous",
                senderAvatar: m.sender.profileImageUrl,
                timestamp: m.createdAt,
              }))
            }));
            
            // Broadcast updated user list
            broadcastOnlineUsers();
          }
        }

        if (message.type === "chat" && currentUser) {
          // Save message to database
          const savedMessage = await storage.createMessage({
            content: message.content,
            senderId: currentUser.id,
          });

          // Broadcast to all connected clients
          broadcastMessage("message", {
            id: savedMessage.id,
            content: savedMessage.content,
            senderId: currentUser.id,
            senderName: currentUser.firstName || currentUser.email || "Anonymous",
            senderAvatar: currentUser.profileImageUrl,
            timestamp: savedMessage.createdAt,
          });
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
      }
    });

    ws.on("close", () => {
      if (currentUser) {
        connectedClients.delete(currentUser.id);
        broadcastOnlineUsers();
      }
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      if (currentUser) {
        connectedClients.delete(currentUser.id);
        broadcastOnlineUsers();
      }
    });
  });

  return httpServer;
}
```

### Server Entry Point

**File: `server/index.ts`**

```typescript
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";

const app = express();
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
```

---

## Client Code

### Entry Point

**File: `client/src/main.tsx`**

```tsx
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);
```

### App Component

**File: `client/src/App.tsx`**

```tsx
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Landing from "@/pages/Landing";
import Home from "@/pages/Home";
import NotFound from "@/pages/not-found";
import { Loader2 } from "lucide-react";

function Router() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Switch>
      {!isAuthenticated ? (
        <Route path="/" component={Landing} />
      ) : (
        <Route path="/" component={Home} />
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
```

### Hooks

**File: `client/src/hooks/useAuth.ts`**

```typescript
import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

export function useAuth() {
  const { data: user, isLoading } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
  };
}
```

**File: `client/src/hooks/useWebSocket.ts`**

```typescript
import { useEffect, useRef, useState, useCallback } from "react";

interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  timestamp: Date;
}

interface OnlineUser {
  id: string;
  username: string;
  avatarUrl?: string;
  isOnline: boolean;
}

interface UseWebSocketOptions {
  userId: string;
  onMessage?: (message: Message) => void;
  onMessages?: (messages: Message[]) => void;
  onUsersUpdate?: (users: OnlineUser[]) => void;
}

export function useWebSocket({
  userId,
  onMessage,
  onMessages,
  onUsersUpdate,
}: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      setIsConnected(true);
      socket.send(JSON.stringify({ type: "auth", userId }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === "message" && onMessage) {
          onMessage({
            ...data.data,
            timestamp: new Date(data.data.timestamp),
          });
        }
        
        if (data.type === "messages" && onMessages) {
          onMessages(
            data.data.map((m: any) => ({
              ...m,
              timestamp: new Date(m.timestamp),
            }))
          );
        }
        
        if (data.type === "users" && onUsersUpdate) {
          onUsersUpdate(data.data);
        }
      } catch (error) {
        console.error("WebSocket message parse error:", error);
      }
    };

    socket.onclose = () => {
      setIsConnected(false);
      // Attempt to reconnect after 3 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        connect();
      }, 3000);
    };

    socket.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    wsRef.current = socket;
  }, [userId, onMessage, onMessages, onUsersUpdate]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const sendMessage = useCallback((content: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "chat", content }));
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    isConnected,
    sendMessage,
    disconnect,
  };
}
```

### Pages

**File: `client/src/pages/Landing.tsx`**

```tsx
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle, Users, Zap, Shield } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-6 w-6 text-primary" />
          <span className="text-xl font-bold">ChatSpace</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button onClick={handleLogin} data-testid="button-login">
            Sign In
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-16 max-w-4xl">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold mb-6">
            Chat with Anyone, Anywhere
          </h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
            Connect with friends, family, and colleagues in real-time. 
            ChatSpace makes communication simple, fast, and secure.
          </p>
          <Button size="lg" onClick={handleLogin} data-testid="button-get-started">
            Get Started
          </Button>
        </div>

        <div className="grid md:grid-cols-2 gap-6 mb-16">
          <Card>
            <CardHeader>
              <Zap className="h-8 w-8 text-primary mb-2" />
              <CardTitle>Real-Time Messaging</CardTitle>
              <CardDescription>
                Messages are delivered instantly with WebSocket technology
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Users className="h-8 w-8 text-primary mb-2" />
              <CardTitle>See Who's Online</CardTitle>
              <CardDescription>
                Know when your friends are available to chat
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Shield className="h-8 w-8 text-primary mb-2" />
              <CardTitle>Secure Authentication</CardTitle>
              <CardDescription>
                Sign in safely with your existing accounts
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <MessageCircle className="h-8 w-8 text-primary mb-2" />
              <CardTitle>Message History</CardTitle>
              <CardDescription>
                Your conversations are saved and always accessible
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        <div className="text-center">
          <p className="text-muted-foreground">
            Ready to start chatting?{" "}
            <Button variant="ghost" onClick={handleLogin} className="p-0 h-auto" data-testid="link-sign-in">
              Sign in now
            </Button>
          </p>
        </div>
      </main>
    </div>
  );
}
```

**File: `client/src/pages/Home.tsx`**

```tsx
import { useState, useCallback, useRef, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useWebSocket } from "@/hooks/useWebSocket";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { MessageBubble } from "@/components/MessageBubble";
import { MessageInput } from "@/components/MessageInput";
import { ChatHeader } from "@/components/ChatHeader";
import { OnlineUsersList } from "@/components/OnlineUsersList";
import { Users, Loader2 } from "lucide-react";

interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  timestamp: Date;
}

interface OnlineUser {
  id: string;
  username: string;
  avatarUrl?: string;
  isOnline: boolean;
}

export default function Home() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<OnlineUser[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleMessage = useCallback((message: Message) => {
    setMessages((prev) => [...prev, message]);
  }, []);

  const handleMessages = useCallback((newMessages: Message[]) => {
    setMessages(newMessages);
  }, []);

  const handleUsersUpdate = useCallback((onlineUsers: OnlineUser[]) => {
    setUsers(onlineUsers);
  }, []);

  const { sendMessage, isConnected } = useWebSocket({
    userId: user?.id || "",
    onMessage: handleMessage,
    onMessages: handleMessages,
    onUsersUpdate: handleUsersUpdate,
  });

  useEffect(() => {
    if (scrollRef.current) {
      const scrollContainer = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  const currentUsername = user?.firstName || user?.email || "You";
  const onlineCount = users.filter((u) => u.isOnline).length;

  if (!user) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-background">
      <aside className="hidden md:flex w-60 border-r bg-sidebar flex-col">
        <div className="h-14 flex items-center px-4 border-b">
          <span className="font-semibold text-sidebar-foreground">Users</span>
        </div>
        <OnlineUsersList users={users} currentUserId={user.id} />
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <ChatHeader
          roomName="General Chat"
          onlineCount={onlineCount}
          onLogout={handleLogout}
          username={currentUsername}
          showMenuButton
          onMenuClick={() => setSidebarOpen(true)}
        />

        <ScrollArea className="flex-1 p-4" ref={scrollRef}>
          <div className="space-y-4 max-w-3xl mx-auto">
            {!isConnected && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground mr-2" />
                <span className="text-sm text-muted-foreground">Connecting...</span>
              </div>
            )}
            {messages.length === 0 && isConnected ? (
              <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
                <Users className="h-12 w-12 mb-4 opacity-50" />
                <p className="text-sm">No messages yet. Start the conversation!</p>
              </div>
            ) : (
              messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  id={msg.id}
                  content={msg.content}
                  senderName={msg.senderName}
                  senderAvatar={msg.senderAvatar}
                  timestamp={msg.timestamp}
                  isOwn={msg.senderId === user.id}
                />
              ))
            )}
          </div>
        </ScrollArea>

        <MessageInput
          onSend={sendMessage}
          disabled={!isConnected}
          placeholder={isConnected ? "Type a message..." : "Connecting..."}
        />
      </div>

      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <div className="h-14 flex items-center px-4 border-b">
            <span className="font-semibold">Users</span>
          </div>
          <OnlineUsersList users={users} currentUserId={user.id} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
```

### Components

**File: `client/src/components/ChatHeader.tsx`**

```tsx
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./ThemeToggle";
import { MessageCircle, Menu, LogOut } from "lucide-react";

interface ChatHeaderProps {
  roomName: string;
  onlineCount: number;
  onMenuClick?: () => void;
  onLogout?: () => void;
  showMenuButton?: boolean;
  username?: string;
}

export function ChatHeader({
  roomName,
  onlineCount,
  onMenuClick,
  onLogout,
  showMenuButton = false,
  username,
}: ChatHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2 h-14 px-4 border-b bg-background sticky top-0 z-10">
      <div className="flex items-center gap-3">
        {showMenuButton && (
          <Button
            size="icon"
            variant="ghost"
            onClick={onMenuClick}
            className="md:hidden"
            data-testid="button-menu"
          >
            <Menu className="h-4 w-4" />
          </Button>
        )}
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold" data-testid="text-room-name">{roomName}</h1>
        </div>
        <span className="text-sm text-muted-foreground" data-testid="text-header-online">
          {onlineCount} online
        </span>
      </div>
      <div className="flex items-center gap-2">
        {username && (
          <span className="text-sm text-muted-foreground hidden sm:block" data-testid="text-current-user">
            {username}
          </span>
        )}
        <ThemeToggle />
        {onLogout && (
          <Button
            size="icon"
            variant="ghost"
            onClick={onLogout}
            data-testid="button-logout"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        )}
      </div>
    </header>
  );
}
```

**File: `client/src/components/MessageBubble.tsx`**

```tsx
import { UserAvatar } from "./UserAvatar";

interface MessageBubbleProps {
  id: string;
  content: string;
  senderName: string;
  senderAvatar?: string;
  timestamp: Date;
  isOwn: boolean;
}

export function MessageBubble({
  id,
  content,
  senderName,
  senderAvatar,
  timestamp,
  isOwn,
}: MessageBubbleProps) {
  const formattedTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(timestamp);

  return (
    <div
      className={`flex gap-3 ${isOwn ? "flex-row-reverse" : "flex-row"}`}
      data-testid={`message-bubble-${id}`}
    >
      {!isOwn && (
        <UserAvatar username={senderName} avatarUrl={senderAvatar} size="sm" />
      )}
      <div
        className={`flex flex-col max-w-md ${isOwn ? "items-end" : "items-start"}`}
      >
        {!isOwn && (
          <span className="text-sm font-semibold text-foreground mb-1" data-testid={`text-sender-${id}`}>
            {senderName}
          </span>
        )}
        <div
          className={`px-4 py-2 rounded-lg ${
            isOwn
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-foreground"
          }`}
        >
          <p className="text-sm whitespace-pre-wrap break-words" data-testid={`text-content-${id}`}>{content}</p>
        </div>
        <span className="text-xs text-muted-foreground mt-1" data-testid={`text-timestamp-${id}`}>
          {formattedTime}
        </span>
      </div>
    </div>
  );
}
```

**File: `client/src/components/MessageInput.tsx`**

```tsx
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send } from "lucide-react";

interface MessageInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function MessageInput({
  onSend,
  disabled = false,
  placeholder = "Type a message...",
}: MessageInputProps) {
  const [message, setMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    const trimmed = message.trim();
    if (trimmed && !disabled) {
      onSend(trimmed);
      setMessage("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [message]);

  return (
    <div className="flex items-end gap-2 p-4 border-t bg-background">
      <Textarea
        ref={textareaRef}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        className="resize-none min-h-[44px] max-h-[120px] flex-1"
        rows={1}
        data-testid="input-message"
      />
      <Button
        onClick={handleSend}
        disabled={disabled || !message.trim()}
        size="icon"
        data-testid="button-send-message"
      >
        <Send className="h-4 w-4" />
      </Button>
    </div>
  );
}
```

**File: `client/src/components/OnlineUsersList.tsx`**

```tsx
import { UserAvatar } from "./UserAvatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users } from "lucide-react";

interface OnlineUser {
  id: string;
  username: string;
  avatarUrl?: string;
  isOnline: boolean;
}

interface OnlineUsersListProps {
  users: OnlineUser[];
  currentUserId?: string;
}

export function OnlineUsersList({ users, currentUserId }: OnlineUsersListProps) {
  const onlineUsers = users.filter((u) => u.isOnline);
  const offlineUsers = users.filter((u) => !u.isOnline);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-4 py-3 border-b">
        <Users className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium" data-testid="text-online-count">
          {onlineUsers.length} online
        </span>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-1">
          {onlineUsers.length > 0 && (
            <div className="space-y-1">
              {onlineUsers.map((user) => (
                <div
                  key={user.id}
                  className={`flex items-center gap-3 px-3 py-2 rounded-md hover-elevate ${
                    user.id === currentUserId ? "bg-accent" : ""
                  }`}
                  data-testid={`user-item-${user.id}`}
                >
                  <UserAvatar
                    username={user.username}
                    avatarUrl={user.avatarUrl}
                    size="sm"
                    showStatus
                    isOnline={user.isOnline}
                  />
                  <span className="text-sm font-medium truncate" data-testid={`text-username-${user.id}`}>
                    {user.username}
                    {user.id === currentUserId && " (you)"}
                  </span>
                </div>
              ))}
            </div>
          )}
          {offlineUsers.length > 0 && (
            <>
              <div className="px-3 py-2 mt-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Offline
                </span>
              </div>
              <div className="space-y-1">
                {offlineUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-md opacity-60"
                    data-testid={`user-item-${user.id}`}
                  >
                    <UserAvatar
                      username={user.username}
                      avatarUrl={user.avatarUrl}
                      size="sm"
                      showStatus
                      isOnline={false}
                    />
                    <span className="text-sm truncate" data-testid={`text-username-${user.id}`}>
                      {user.username}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
```

**File: `client/src/components/UserAvatar.tsx`**

```tsx
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface UserAvatarProps {
  username: string;
  avatarUrl?: string;
  size?: "sm" | "md" | "lg";
  showStatus?: boolean;
  isOnline?: boolean;
}

export function UserAvatar({
  username,
  avatarUrl,
  size = "md",
  showStatus = false,
  isOnline = false,
}: UserAvatarProps) {
  const initials = username
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-16 w-16",
  };

  const statusSizeClasses = {
    sm: "h-2 w-2",
    md: "h-2.5 w-2.5",
    lg: "h-3 w-3",
  };

  return (
    <div className="relative">
      <Avatar className={sizeClasses[size]}>
        <AvatarImage src={avatarUrl} alt={username} />
        <AvatarFallback className="bg-primary text-primary-foreground text-sm font-medium">
          {initials}
        </AvatarFallback>
      </Avatar>
      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 block rounded-full ring-2 ring-background ${statusSizeClasses[size]} ${
            isOnline ? "bg-status-online" : "bg-status-offline"
          }`}
          data-testid={`status-indicator-${username}`}
        />
      )}
    </div>
  );
}
```

**File: `client/src/components/ThemeToggle.tsx`**

```tsx
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const shouldBeDark = stored === "dark" || (!stored && prefersDark);
    setIsDark(shouldBeDark);
    document.documentElement.classList.toggle("dark", shouldBeDark);
  }, []);

  const toggle = () => {
    const newValue = !isDark;
    setIsDark(newValue);
    localStorage.setItem("theme", newValue ? "dark" : "light");
    document.documentElement.classList.toggle("dark", newValue);
  };

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={toggle}
      data-testid="button-theme-toggle"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
```

### Query Client

**File: `client/src/lib/queryClient.ts`**

```typescript
import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
```

---

## Styling

**File: `client/src/index.css`** (excerpt - key variables)

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

/* LIGHT MODE */
:root {
  --background: 0 0% 100%;
  --foreground: 0 0% 10%;
  --primary: 217 91% 60%;
  --primary-foreground: 0 0% 98%;
  --muted: 0 0% 93%;
  --muted-foreground: 0 0% 40%;
  --card: 0 0% 98%;
  --sidebar: 0 0% 96%;
  /* ... more variables */
}

/* DARK MODE */
.dark {
  --background: 0 0% 7%;
  --foreground: 0 0% 98%;
  --primary: 217 91% 60%;
  --primary-foreground: 0 0% 98%;
  --muted: 0 0% 15%;
  --muted-foreground: 0 0% 63%;
  --card: 0 0% 9%;
  --sidebar: 0 0% 11%;
  /* ... more variables */
}
```

---

## HTML Template

**File: `client/index.html`**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1" />
    <title>ChatSpace - Real-Time Messaging</title>
    <meta name="description" content="Connect and chat with anyone, anywhere. ChatSpace offers real-time messaging with a clean, modern interface." />
    <meta property="og:title" content="ChatSpace - Real-Time Messaging" />
    <meta property="og:description" content="Connect and chat with anyone, anywhere in real-time." />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap" rel="stylesheet">
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

---

## Summary

This document contains the complete source code for ChatSpace, a real-time messaging application featuring:

- **Backend**: Express.js server with WebSocket support, PostgreSQL database with Drizzle ORM, Replit Auth integration
- **Frontend**: React with TypeScript, Tailwind CSS, shadcn/ui components
- **Real-time**: WebSocket-based messaging with automatic reconnection
- **Authentication**: OpenID Connect via Replit Auth supporting Google, GitHub, and other providers
- **Features**: Online user presence, message history, dark/light theme toggle, responsive design
