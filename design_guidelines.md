# Design Guidelines: Real-Time Chat Application

## Design Approach

**Selected Approach:** Design System with Modern Chat References
- **Primary References:** Discord, Slack, Telegram (modern messaging aesthetics)
- **Design System:** Material Design principles for component structure
- **Key Principles:** Clarity, real-time responsiveness, conversation flow, minimal distractions

---

## Typography System

**Font Family:** Inter (via Google Fonts CDN)

**Scale:**
- Chat messages: text-sm (14px)
- Usernames in chat: text-sm font-semibold
- Timestamps: text-xs (12px)
- Input field: text-base (16px)
- Section headers: text-lg font-semibold
- User list names: text-sm
- Authentication forms: text-base

---

## Layout System

**Spacing Primitives:** Tailwind units of 2, 3, 4, 6, and 8
- Component padding: p-4
- Message gaps: space-y-3
- Section spacing: space-y-6
- Tight spacing: gap-2
- Standard margins: m-4, mx-6

**Grid Structure:**
```
Desktop: Three-column layout
- Left sidebar: 240px (user list, online status)
- Main chat area: flex-1 (messages + input)
- Optional right panel: 280px (user info/settings - collapsible)

Mobile: Single column with slide-out drawer for user list
```

**Container Max-Widths:**
- Chat messages: No max-width (full container)
- Auth forms: max-w-md
- Settings modals: max-w-2xl

---

## Core Components

### Authentication Pages
- Centered card layout (max-w-md)
- Logo/app name at top
- Form with email/password or OAuth buttons
- Clean, minimal design with focus on login action
- "Sign in with Google/GitHub" prominent buttons
- Links for sign up/forgot password below form

### Main Chat Interface

**Left Sidebar:**
- App branding at top (h-16 flex items)
- Online users section with green dot indicators
- Scrollable user list with avatars (32px circular)
- "X users online" counter
- User hover shows full info

**Chat Area:**
- Header bar: Chat room name, online count (h-14 sticky top-0)
- Messages container: flex-1 overflow-y-auto with padding p-6
- Fixed input area at bottom (h-16 with p-4)

**Message Bubbles:**
- Left-aligned for others, right-aligned for current user
- Avatar (32px) next to others' messages
- Username above message (text-sm font-semibold)
- Message text in rounded-lg bubble (px-4 py-2)
- Timestamp below (text-xs opacity-70)
- Max width: max-w-2xl for readability
- Spacing between messages: space-y-4

**Message Input:**
- Full-width container with rounded border
- Text input: flex-1 with px-4
- Send button: Icon button (w-10 h-10) or text button
- Flex row layout with gap-2
- Focus states clearly visible

**User Presence:**
- Small circular indicator (w-2 h-2) next to username
- Online/offline status
- Last seen timestamp for offline users

### Header Component
- Fixed height (h-14)
- Room title (text-lg font-semibold)
- User count with icon
- Settings/menu button (right-aligned)

### User Profile Card (Hover/Click)
- Small modal/popover (max-w-sm)
- User avatar (64px)
- Username and status
- Join date
- Quick actions (message, view profile)

---

## Component Specifications

**Icons:** Heroicons via CDN
- Send: paper-airplane
- Users: user-group
- Settings: cog-6-tooth
- Online status: circle (filled)
- Menu: bars-3

**Buttons:**
- Primary (Send): px-4 py-2 rounded-lg font-medium
- Icon buttons: p-2 rounded-lg
- OAuth buttons: w-full py-3 rounded-lg with icon + text

**Form Inputs:**
- Height: h-11
- Padding: px-4
- Border radius: rounded-lg
- Focus ring visible

**Avatars:**
- Circular (rounded-full)
- Sizes: 32px (chat), 40px (sidebar), 64px (profile)
- Fallback: Initials centered

**Scrollbars:**
- Custom thin scrollbar for chat area
- Auto-scroll to bottom on new messages

---

## Layout Behavior

**Responsive Breakpoints:**
- Mobile (<768px): Single column, hamburger for user list
- Tablet (768px+): Two columns (chat + collapsible sidebar)
- Desktop (1024px+): Full three-column layout

**Chat Flow:**
- Messages stack vertically with consistent spacing
- Newest messages at bottom
- Auto-scroll on new message arrival
- Smooth scrolling behavior

**Authentication Flow:**
- Centered layout on full viewport
- Simple, distraction-free forms
- Clear visual hierarchy for login options

---

## Accessibility

- Focus indicators on all interactive elements
- Keyboard navigation for message input (Enter to send, Shift+Enter for new line)
- ARIA labels for icon buttons
- Screen reader announcements for new messages
- Sufficient contrast for text over backgrounds
- Semantic HTML for message structure

---

## Animations

**Minimal, purposeful animations only:**
- New message fade-in (200ms)
- User join/leave notification (subtle)
- Send button press feedback
- No elaborate transitions or effects

---

## Images

**No hero images needed** - This is a utility application focused on functionality.

**Required images:**
- User avatars (circular, loaded dynamically)
- Default avatar placeholder (use initials with generated background)
- App logo/icon (32px for header, 64px for auth pages)

All images should be optimized and lazy-loaded where appropriate.