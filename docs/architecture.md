# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The backend listens on `8000` by default. An existing `PORT` environment variable can override the local API listening port; leave it unset for the standard Vite proxy setup, which targets `8000`.
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: React screens call the backend through the shared `src/api/client.ts` client. Each screen displays loading, successful data, empty, and accessible error states. The Workouts screen requests suggestions for `mona@example.com`, URL-encoded as `mona%40example.com`.
- Logic tier decision: Express routes pass requests to service functions. The services validate activity and team input, check that activity references exist, and implement leaderboard and workout suggestion behavior. Team creation stores submitted member IDs but does not check that each ID belongs to an existing user. Invalid activity input and malformed IDs return `400`; missing referenced users or teams and unknown workout-suggestion users return `404`.
- Data tier decision: Mongoose schemas require user `name`, `email`, and `fitnessGoal`; team `name` and `mascot`; activity `user`, `team`, `type`, `minutes`, `points`, and `occurredAt`; and workout `focus`, `minutes`, and `difficulty`. Team `members` defaults to an empty array. User and team relationships remain ObjectId references.
- Activity tracking approach: Activity creation requires an existing user and team, a non-empty type, and finite positive minutes. Points are set equal to minutes, and `occurredAt` is set to the creation time.
- Team management approach: Team creation requires a non-empty name and mascot and saves the supplied members. Mongoose supplies an empty members array when none is provided.
- Leaderboard approach: Sum stored activity points for each team with activities, retrieve each team's name, sort totals from highest to lowest, and assign ranks starting at `1`. Teams without activities are currently omitted.
- Workout suggestions approach: Find the user by email and return `404` if no user exists. Prefer a workout whose focus matches the user's fitness goal; if none matches, try the latest activity's type. Include a reason with the suggestion. If neither matches, return an empty suggestions list.

## Test plan

Previously confirmed results:

| Command | What it checks | Result |
| --- | --- | --- |
| `npm run test:data --prefix octofit-tracker/backend` | Mongoose required fields, team member defaults, and safe, repeatable demo seeding. A failure points to model validation or seed behavior. | Passed: 5/5 tests. |
| `npm run test:api --prefix octofit-tracker/backend` | Activity and team endpoints, invalid input handling, leaderboard totals/ranks, and workout suggestions. A failure points to API service behavior or its database interactions. | Passed: 4/4 tests. |
| `npm test --prefix octofit-tracker/frontend` | Screen data rendering, API requests, loading, empty, and accessible error states. A failure points to frontend request or display behavior. | Passed: 15/15 tests. |
| `npm run build --prefix octofit-tracker/backend` | Backend TypeScript compilation. A failure points to backend type or compile errors. | Passed. |
| `npm run build --prefix octofit-tracker/frontend` | Frontend TypeScript compilation and Vite production bundling. A failure points to frontend type or build errors. | Passed. |
