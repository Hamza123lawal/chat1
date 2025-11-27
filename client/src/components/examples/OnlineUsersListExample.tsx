import { OnlineUsersList } from "../OnlineUsersList";

// todo: remove mock functionality
const mockUsers = [
  { id: "1", username: "You", isOnline: true },
  { id: "2", username: "Sarah Chen", isOnline: true },
  { id: "3", username: "Mike Johnson", isOnline: true },
  { id: "4", username: "Emma Davis", isOnline: false },
  { id: "5", username: "Alex Wong", isOnline: false },
];

export default function OnlineUsersListExample() {
  return (
    <div className="w-60 h-screen border-r bg-sidebar">
      <OnlineUsersList users={mockUsers} currentUserId="1" />
    </div>
  );
}
