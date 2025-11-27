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
