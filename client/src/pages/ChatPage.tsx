import { useState, useEffect, useRef, useCallback } from "react";
import { ChatRoom } from "@/components/ChatRoom";
import { AuthForm } from "@/components/AuthForm";
import { useToast } from "@/hooks/use-toast";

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

export default function ChatPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: string; username: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<OnlineUser[]>([]);
  const { toast } = useToast();

  // todo: remove mock functionality - this simulates other users for demo purposes
  useEffect(() => {
    if (isAuthenticated && currentUser) {
      const mockOtherUsers: OnlineUser[] = [
        { id: "demo-1", username: "Sarah Chen", isOnline: true },
        { id: "demo-2", username: "Mike Johnson", isOnline: true },
        { id: "demo-3", username: "Emma Davis", isOnline: false },
      ];
      
      setUsers([
        { id: currentUser.id, username: currentUser.username, isOnline: true },
        ...mockOtherUsers,
      ]);

      // todo: remove mock functionality - simulated welcome messages
      const welcomeMessages: Message[] = [
        {
          id: "welcome-1",
          content: "Welcome to the chat room!",
          senderId: "demo-1",
          senderName: "Sarah Chen",
          timestamp: new Date(Date.now() - 1000 * 60 * 5),
        },
        {
          id: "welcome-2",
          content: "Feel free to say hi!",
          senderId: "demo-2",
          senderName: "Mike Johnson",
          timestamp: new Date(Date.now() - 1000 * 60 * 2),
        },
      ];
      setMessages(welcomeMessages);
    }
  }, [isAuthenticated, currentUser]);

  const handleLogin = useCallback((username: string) => {
    setIsLoading(true);
    
    // todo: remove mock functionality - simulate auth delay
    setTimeout(() => {
      const userId = `user-${Date.now()}`;
      setCurrentUser({ id: userId, username });
      setIsAuthenticated(true);
      setIsLoading(false);
      
      toast({
        title: "Welcome!",
        description: `You've joined as ${username}`,
      });
    }, 800);
  }, [toast]);

  const handleSendMessage = useCallback((content: string) => {
    if (!currentUser) return;

    const newMessage: Message = {
      id: `msg-${Date.now()}`,
      content,
      senderId: currentUser.id,
      senderName: currentUser.username,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, newMessage]);

    // todo: remove mock functionality - simulate response from other user
    if (messages.length < 10) {
      setTimeout(() => {
        const responses = [
          "That's interesting!",
          "I agree with you.",
          "Thanks for sharing!",
          "Great point!",
        ];
        const randomResponse = responses[Math.floor(Math.random() * responses.length)];
        const responseMessage: Message = {
          id: `msg-${Date.now()}-response`,
          content: randomResponse,
          senderId: "demo-1",
          senderName: "Sarah Chen",
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, responseMessage]);
      }, 1500 + Math.random() * 1500);
    }
  }, [currentUser, messages.length]);

  const handleLogout = useCallback(() => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setMessages([]);
    setUsers([]);
    toast({
      title: "Logged out",
      description: "You've left the chat room",
    });
  }, [toast]);

  if (!isAuthenticated || !currentUser) {
    return <AuthForm onLogin={handleLogin} isLoading={isLoading} />;
  }

  return (
    <ChatRoom
      roomName="General Chat"
      messages={messages}
      users={users}
      currentUserId={currentUser.id}
      currentUsername={currentUser.username}
      onSendMessage={handleSendMessage}
      onLogout={handleLogout}
    />
  );
}
