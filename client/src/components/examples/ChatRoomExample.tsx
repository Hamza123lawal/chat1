import { ChatRoom } from "../ChatRoom";

// todo: remove mock functionality
const mockUsers = [
  { id: "1", username: "You", isOnline: true },
  { id: "2", username: "Sarah Chen", isOnline: true },
  { id: "3", username: "Mike Johnson", isOnline: true },
  { id: "4", username: "Emma Davis", isOnline: false },
];

// todo: remove mock functionality
const mockMessages = [
  {
    id: "1",
    content: "Hey everyone! Just joined the chat.",
    senderId: "2",
    senderName: "Sarah Chen",
    timestamp: new Date(Date.now() - 1000 * 60 * 30),
  },
  {
    id: "2",
    content: "Welcome! How's it going?",
    senderId: "3",
    senderName: "Mike Johnson",
    timestamp: new Date(Date.now() - 1000 * 60 * 25),
  },
  {
    id: "3",
    content: "Pretty good! Working on some new features for the app.",
    senderId: "2",
    senderName: "Sarah Chen",
    timestamp: new Date(Date.now() - 1000 * 60 * 20),
  },
  {
    id: "4",
    content: "That sounds exciting! I've been testing the new chat interface.",
    senderId: "1",
    senderName: "You",
    timestamp: new Date(Date.now() - 1000 * 60 * 15),
  },
  {
    id: "5",
    content: "The real-time messaging is working smoothly now.",
    senderId: "3",
    senderName: "Mike Johnson",
    timestamp: new Date(Date.now() - 1000 * 60 * 10),
  },
];

export default function ChatRoomExample() {
  return (
    <ChatRoom
      roomName="General Chat"
      messages={mockMessages}
      users={mockUsers}
      currentUserId="1"
      currentUsername="You"
      onSendMessage={(msg) => console.log("Send message:", msg)}
      onLogout={() => console.log("Logout clicked")}
    />
  );
}
