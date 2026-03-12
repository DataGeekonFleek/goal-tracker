# Goal Tracker - Identity-Driven Goal Achievement

A Progressive Web App (PWA) for tracking goals through identity statements, outcome goals, process goals, and daily supporting tasks. Built with Next.js 14, TypeScript, Tailwind CSS, and Firebase.

## Philosophy

This app is based on a hierarchical goal framework:

1. **Identity Statements** - Who you're becoming (e.g., "I am becoming a gym girlie in the best shape of her life")
2. **Outcome Goals** - Measurable results that prove the identity (e.g., "Lose 20 lbs", "Run an 8 min mile")
3. **Process Goals** - Weekly habits that drive outcomes (e.g., "Workout 4x per week")
4. **Supporting Tasks** - Concrete daily actions that enable processes (e.g., "Wash gym clothes", "Meal prep Sunday")

## Features

### MVP (Phase 1) - Currently Building
- ✅ Project structure and data models
- ✅ Basic UI shell with navigation
- ✅ Setup flow for creating identity cascades
- 🚧 Firebase integration
- 🚧 Identity cascade creation flow
- 🚧 Daily view with task completion
- 🚧 Weekly view with process goal tracking
- 🚧 Streak calculation and badges
- 🚧 Color-coding and filtering by identity
- 🚧 Google Calendar sync (one-way: app → Calendar)

### Phase 2 - Future
- Bidirectional Calendar sync
- Archive view
- PWA optimization (offline support, install prompts)
- Badge system enhancements
- Analytics and insights

## Tech Stack

**Frontend:**
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- React Query (server state)
- Zustand (client state)

**Backend:**
- Firebase (Firestore + Auth + Cloud Functions)
- Google Calendar API

**Deployment:**
- Vercel (recommended)

## Data Model

### Core Entities

**Identity** (1 → many Outcomes)
- statement, color, order, isArchived

**OutcomeGoal** (1 → many Processes)
- identityId, description, deadline (optional), isCompleted

**ProcessGoal** (1 → many Tasks)
- outcomeGoalId, description, timeFrame (daily/weekly/monthly), frequency
- Streak tracking: currentStreak, longestStreak, totalSuccessfulWeeks, percentageSuccessful

**SupportingTask** (many → many Processes)
- processGoalIds[], description, scheduledDate, isRecurring, status
- googleCalendarEventId (for sync)

**WeeklyProgress** (historical record)
- processGoalId, weekStartDate, targetFrequency, actualFrequency, wasSuccessful

**Badge** (achievements)
- type: early_completion, comeback, first_streak_after_comeback, milestone

## Setup Instructions

### Prerequisites
- Node.js 18+ and npm
- Firebase project
- Google Cloud project (for Calendar API)

### Installation

1. Clone and install dependencies:
```bash
npm install
```

2. Create Firebase project:
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Create a new project
   - Enable Firestore Database
   - Enable Authentication (Google provider)
   - Get your config from Project Settings

3. Set up environment variables:
```bash
cp .env.local.example .env.local
```

Fill in your Firebase config:
```
NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
NEXT_PUBLIC_FIREBASE_APP_ID=your-app-id
```

4. Run development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project Structure

```
goal-tracker/
├── app/                    # Next.js App Router pages
│   ├── layout.tsx         # Root layout with providers
│   ├── page.tsx           # Home/dashboard page
│   ├── providers.tsx      # React Query provider
│   ├── setup/             # Identity creation flow
│   └── globals.css        # Global styles
├── components/            # Reusable React components
├── lib/                   # Utilities and configuration
│   ├── firebase.ts        # Firebase initialization
│   ├── store.ts           # Zustand state management
│   └── utils.ts           # Helper functions (dates, streaks)
├── types/                 # TypeScript type definitions
│   └── index.ts           # Core data models
└── public/               # Static assets
    └── manifest.json     # PWA manifest
```

## Development Roadmap

### Current Focus: MVP Build Order

1. ✅ Auth + basic data model
2. 🚧 Identity cascade creation flow
3. Daily view with task completion
4. Weekly view with process goal tracking
5. Streak calculation + badges
6. Filters & color-coding
7. Google Calendar sync (one-way)
8. Bidirectional Calendar sync
9. Archive view
10. PWA optimization

### Key Features to Implement

**Streak Logic:**
- Week starts Monday
- Process goal marked successful when target met (e.g., 4 workouts)
- All supporting tasks auto-complete when process goal completes
- Streak breaks after missing 1 full week
- Badges: early completion, comeback after missing week, first streak after comeback

**Calendar Sync:**
- Tasks sync to Google Calendar as reminders/tasks
- Real-time bidirectional sync via Firebase Cloud Functions
- Calendar events sync back to app completion status

**Filtering:**
- By identity (color-coded)
- By status (all/pending/completed)
- Multiple identities can be selected simultaneously

## Design Decisions

**Week Definition:** Weeks start on Monday (based on user preference)

**Process Goal Completion:** When a process goal target is met (e.g., 4th workout), all associated supporting tasks auto-mark as complete

**Streaks:** Only tracked at weekly level for MVP. Daily streaks are future enhancement

**Identity Limit:** 6-10 identity statements to prevent overwhelm

**Task Assignment:** Default to one-time with option to make recurring (full recurrence patterns in Phase 2)

## Contributing

This is a personal project but open to suggestions. File issues or PRs if you have ideas!

## License

MIT
