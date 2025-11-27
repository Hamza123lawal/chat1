import { useRef, useEffect, useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageBubble } from "./MessageBubble";
import { MessageInput } from "./MessageInput";
import { ChatHeader } from "./ChatHeader";
import { OnlineUsersList } from "./OnlineUsersList";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";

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

interface ChatRoomProps {
  roomName: string;
  messages: Message[];
  users: OnlineUser[];
  currentUserId: string;
  currentUsername: string;
  onSendMessage: (content: string) => void;
  onLogout: () => void;
}

export function ChatRoom({
  roomName,
  messages,
  users,
  currentUserId,
  currentUsername,
  onSendMessage,
  onLogout,
}: ChatRoomProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const onlineCount = users.filter((u) => u.isOnline).length;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="flex h-screen w-full bg-background">
      <aside className="hidden md:flex w-60 border-r bg-sidebar flex-col">
        <div className="h-14 flex items-center px-4 border-b">
          <span className="font-semibold text-sidebar-foreground">Users</span>
        </div>
        <OnlineUsersList users={users} currentUserId={currentUserId} />
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <ChatHeader
          roomName={roomName}
          onlineCount={onlineCount}
          onLogout={onLogout}
          username={currentUsername}
          showMenuButton
          onMenuClick={() => setSidebarOpen(true)}
        />

        <ScrollArea className="flex-1 p-4" ref={scrollRef}>
          <div className="space-y-4 max-w-3xl mx-auto">
            {messages.length === 0 ? (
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
                  isOwn={msg.senderId === currentUserId}
                />
              ))
            )}
          </div>
        </ScrollArea>

        <MessageInput
          onSend={onSendMessage}
          placeholder="Type a message..."
        />
      </div>

      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <div className="h-14 flex items-center px-4 border-b">
            <span className="font-semibold">Users</span>
          </div>
          <OnlineUsersList users={users} currentUserId={currentUserId} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
