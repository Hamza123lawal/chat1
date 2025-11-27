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
