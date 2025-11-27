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
