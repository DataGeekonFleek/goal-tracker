# Development Guide

## What's Been Built

### ✅ Foundation Complete

1. **Project Structure**
   - Next.js 14 with App Router
   - TypeScript configuration
   - Tailwind CSS setup
   - PWA manifest

2. **Data Models** (`/types/index.ts`)
   - Complete TypeScript interfaces for all entities
   - Identity → Outcome → Process → Task hierarchy
   - Weekly progress tracking
   - Badge system types
   - UI state types for filters and views

3. **State Management** (`/lib/store.ts`)
   - Zustand store for client state
   - Filter state (identities, status, view mode, date)
   - UI state (sidebar, modals)

4. **Utilities** (`/lib/utils.ts`)
   - Date handling (week start/end, ISO week formatting)
   - Streak calculation logic
   - Success percentage calculation
   - Identity color palette (10 colors)

5. **Firebase Setup** (`/lib/firebase.ts`)
   - Configuration structure
   - Auth, Firestore, Functions initialization
   - Offline persistence ready

6. **UI Shell**
   - Home page with view mode switching
   - Setup flow skeleton (identity → outcomes → processes → tasks)
   - Navigation structure
   - Basic responsive layout

## Next Implementation Steps

### Step 1: Firebase Integration

**Create Firestore collections:**

```typescript
// Collections structure
users/{userId}
identities/{identityId}
outcomeGoals/{outcomeGoalId}
processGoals/{processGoalId}
supportingTasks/{taskId}
weeklyProgress/{progressId}
badges/{badgeId}
```

**Security Rules:**
```javascript
service cloud.firestore {
  match /databases/{database}/documents {
    // All collections require authentication and user ownership
    match /{collection}/{docId} {
      allow read, write: if request.auth != null 
        && request.auth.uid == resource.data.userId;
    }
  }
}
```

**Files to create:**
- `lib/firestore/identities.ts` - CRUD operations for identities
- `lib/firestore/outcomes.ts` - CRUD for outcome goals
- `lib/firestore/processes.ts` - CRUD for process goals + streak updates
- `lib/firestore/tasks.ts` - CRUD for tasks + status updates
- `lib/firestore/progress.ts` - Weekly progress tracking

### Step 2: Authentication

**Create auth components:**
- `components/AuthProvider.tsx` - Firebase auth context
- `components/LoginPage.tsx` - Google sign-in UI
- `app/api/auth/` - API routes for auth handling

**Add to layout:**
```typescript
export default function RootLayout() {
  return (
    <AuthProvider>
      <Providers>
        {children}
      </Providers>
    </AuthProvider>
  );
}
```

### Step 3: Identity Cascade Creation

**Enhance setup flow:**
1. Complete form validation
2. Add Firebase write operations
3. Implement suggestion system for process goals
   - When user types "eat 1 protein DBS a week", suggest "make DBS every Sunday"
4. Add deadline picker for outcomes (optional)
5. Task scheduling UI with day selector
6. Multi-select for tasks supporting multiple processes

**Files to update:**
- `app/setup/page.tsx` - Full implementation
- Create `components/IdentityForm.tsx`
- Create `components/OutcomeForm.tsx`
- Create `components/ProcessForm.tsx`
- Create `components/TaskForm.tsx`

### Step 4: Daily View

**Create:**
- `app/daily/page.tsx` - Main daily view
- `components/DailyTaskList.tsx` - List of tasks for selected day
- `components/TaskCard.tsx` - Individual task with checkbox
- `components/DateNavigator.tsx` - Previous/next day navigation
- `components/IdentityFilter.tsx` - Multi-select filter by identity

**Logic:**
```typescript
// When task is checked off:
1. Update task status to 'completed'
2. Check if all tasks for any process goal are complete
3. If process goal target met, mark process as successful for week
4. Auto-complete all other tasks for that process
5. Update WeeklyProgress record
6. Recalculate streak if needed
7. Award badges (early completion, etc.)
```

### Step 5: Weekly View

**Create:**
- `app/weekly/page.tsx` - Weekly progress overview
- `components/WeeklyProcessCard.tsx` - Process goal with progress bar
- `components/StreakBadge.tsx` - Display current/longest streak
- `components/WeekNavigator.tsx` - Navigate between weeks

**Display:**
- All process goals grouped by identity
- Progress toward weekly target (e.g., "3/4 workouts completed")
- Streak indicators
- Success percentage
- Badges earned

### Step 6: Identity Cascade View

**Create:**
- `app/cascade/page.tsx` - Full hierarchy view
- `components/IdentityCard.tsx` - Expandable identity section
- `components/OutcomeCard.tsx` - Outcome with linked processes
- `components/ProcessCard.tsx` - Process with linked tasks

**Features:**
- Collapsible sections
- Edit/archive buttons
- Add new outcomes/processes/tasks
- Visual connection lines between hierarchy levels

### Step 7: Streak & Badge System

**Implement:**
- `lib/streaks.ts` - Streak calculation logic
- `lib/badges.ts` - Badge awarding logic
- `components/BadgeModal.tsx` - Celebration when badge earned
- `components/BadgeCollection.tsx` - View all earned badges

**Badge triggers:**
- Early completion: Process goal met before Sunday
- Comeback: First successful week after missing 1+ weeks
- First streak after comeback: First streak week after comeback
- Milestones: 5, 10, 25, 52 week streaks

### Step 8: Google Calendar Integration

**Backend (Cloud Functions):**

Create Firebase Cloud Functions:
```javascript
// functions/src/index.ts

// Trigger when task is created/updated
exports.syncTaskToCalendar = functions.firestore
  .document('supportingTasks/{taskId}')
  .onWrite(async (change, context) => {
    // Create/update/delete Google Calendar event
  });

// Webhook endpoint for Calendar changes
exports.calendarWebhook = functions.https.onRequest(async (req, res) => {
  // Update task status when Calendar event changes
});
```

**Frontend:**
- `lib/calendar.ts` - Google Calendar API client
- `components/CalendarSyncButton.tsx` - Manual sync trigger
- Add OAuth flow for Calendar permissions

### Step 9: Filters & Polish

**Create:**
- `components/FilterPanel.tsx` - Sidebar with all filters
- `components/ColorLegend.tsx` - Show identity colors
- Add animations with Framer Motion or CSS
- Loading states
- Error handling
- Empty states

### Step 10: PWA Optimization

**Add:**
- Service worker for offline support
- Install prompt
- Offline data persistence
- Background sync for Calendar
- Push notifications (optional)

## Code Patterns to Follow

### React Query Patterns

```typescript
// Fetching data
const { data: identities } = useQuery({
  queryKey: ['identities', userId],
  queryFn: () => getIdentities(userId),
});

// Mutations
const createIdentity = useMutation({
  mutationFn: (identity: Partial<Identity>) => addIdentity(identity),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['identities'] });
  },
});
```

### Firestore Patterns

```typescript
// Real-time listener
const [tasks, setTasks] = useState<SupportingTask[]>([]);

useEffect(() => {
  const q = query(
    collection(db, 'supportingTasks'),
    where('userId', '==', userId),
    where('scheduledDate', '==', selectedDate)
  );
  
  const unsubscribe = onSnapshot(q, (snapshot) => {
    const tasks = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as SupportingTask));
    setTasks(tasks);
  });
  
  return unsubscribe;
}, [userId, selectedDate]);
```

### Process Goal Completion Logic

```typescript
async function handleTaskComplete(taskId: string) {
  // 1. Mark task complete
  await updateTask(taskId, { status: 'completed', completedAt: new Date() });
  
  // 2. Check all process goals this task supports
  const task = await getTask(taskId);
  
  for (const processGoalId of task.processGoalIds) {
    const processGoal = await getProcessGoal(processGoalId);
    const allTasks = await getTasksForProcess(processGoalId);
    const completedTasks = allTasks.filter(t => t.status === 'completed');
    
    // 3. If target met, auto-complete remaining tasks
    if (completedTasks.length >= processGoal.frequency) {
      const remainingTasks = allTasks.filter(t => t.status === 'pending');
      await Promise.all(
        remainingTasks.map(t => 
          updateTask(t.id, { status: 'auto-completed', completedAt: new Date() })
        )
      );
      
      // 4. Record weekly progress
      await recordWeeklyProgress(processGoalId);
      
      // 5. Update streak
      await updateStreak(processGoalId);
      
      // 6. Award badges
      await checkAndAwardBadges(processGoalId);
    }
  }
}
```

## Testing Checklist

Before each phase:
- [ ] TypeScript compiles without errors
- [ ] All Firebase rules tested
- [ ] Real-time listeners clean up properly
- [ ] Loading and error states implemented
- [ ] Mobile responsive
- [ ] Offline functionality works
- [ ] Calendar sync bidirectional

## Performance Considerations

1. **Firestore Query Optimization**
   - Create composite indexes for common queries
   - Use pagination for large lists
   - Cache aggressively with React Query

2. **Real-time Listeners**
   - Only listen to visible data
   - Unsubscribe when components unmount
   - Batch updates where possible

3. **Calendar Sync**
   - Debounce API calls
   - Use webhooks instead of polling
   - Queue operations in Cloud Functions

## Deployment

### Vercel Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables in Vercel dashboard
```

### Firebase Setup

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login
firebase login

# Initialize
firebase init

# Deploy functions
firebase deploy --only functions
```

## Future Enhancements

- Custom recurrence patterns for tasks
- AI-powered suggestions for process goals
- Analytics dashboard
- Team/family shared goals
- Integrations (Strava, MyFitnessPal, etc.)
- Voice input for task completion
- Apple Health/Google Fit sync
