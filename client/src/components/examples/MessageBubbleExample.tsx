import { MessageBubble } from "../MessageBubble";

export default function MessageBubbleExample() {
  return (
    <div className="p-6 space-y-4 bg-background min-h-screen">
      <MessageBubble
        id="1"
        content="Hey, how's it going?"
        senderName="Sarah Chen"
        timestamp={new Date()}
        isOwn={false}
      />
      <MessageBubble
        id="2"
        content="Pretty good! Just finished the new feature."
        senderName="You"
        timestamp={new Date()}
        isOwn={true}
      />
      <MessageBubble
        id="3"
        content="That's awesome! Can't wait to see it in action. Let me know when it's ready for review."
        senderName="Mike Johnson"
        timestamp={new Date()}
        isOwn={false}
      />
    </div>
  );
}
