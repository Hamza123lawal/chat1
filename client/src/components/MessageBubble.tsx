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
