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
