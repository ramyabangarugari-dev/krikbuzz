\# Krikbuzz Live — System Architecture



\## 1. Project Overview



Krikbuzz Live is a mobile-first cricket match centre built with a browser-based frontend and a Node.js backend. It provides a simulated live match experience with ball-by-ball updates, user accounts, predictions, a leaderboard, fan chat and AI-assisted features.



\*\*Important:\*\* The current match simulator uses fictional teams and players. It is not a real-world cricket data feed.



\## 2. Technology Stack



| Layer | Technology |

|---|---|

| Frontend | HTML, CSS, JavaScript |

| Backend | Node.js native HTTP server |

| Real-time communication | WebSocket (`ws`) |

| Database | SQLite (`node:sqlite`) |

| AI integration | Groq API and Gemini API |

| Optional distributed messaging | Redis Pub/Sub |

| Offline support | Service Worker |

| Testing | Node.js test runner |



\## 3. High-Level Architecture



```text

&#x20;            USER / BROWSER

&#x20;                   |

&#x20;                   v

&#x20;       HTML + CSS + JavaScript

&#x20;         (Mobile-first interface)

&#x20;                   |

&#x20;         HTTP API / WebSocket

&#x20;                   |

&#x20;                   v

&#x20;            NODE.JS SERVER

&#x20;             server.js

&#x20;                   |

&#x20;      +------------+-------------+

&#x20;      |            |             |

&#x20;      v            v             v

&#x20;  Match Engine   Auth \& API    WebSocket Hub

&#x20;   engine.js     handlers       delivery.js

&#x20;      |            |             |

&#x20;      +------------+-------------+

&#x20;                   |

&#x20;                   v

&#x20;               SQLITE

&#x20;            Persistent Data

&#x20;                   |

&#x20;         +---------+----------+

&#x20;         |                    |

&#x20;         v                    v

&#x20;     AI MODULE             REDIS

&#x20;      ai.js             (Optional)

&#x20;         |

&#x20;    +----+-----+

&#x20;    |          |

&#x20;    v          v

&#x20;   GROQ      GEMINI

&#x20;  Primary    Fallback

```



\## 4. Main Components



\### Frontend — `public/`



\- `index.html`: Main application structure.

\- `style.css`: Responsive interface and visual styling.

\- `app.js`: Frontend state, user interactions and rendering.

\- `match.js`: Match-related interface functionality.

\- `probability.js`: Match probability calculations and display.

\- `prob-worker.js`: Probability processing.

\- `sw.js`: Service Worker for app-shell caching.



\### Backend — `server.js`



The main server is responsible for:



\- HTTP API routing.

\- User signup, login and session validation.

\- Role-based admin access.

\- SQLite database operations.

\- Match simulation scheduling.

\- WebSocket connection handling.

\- Ball history and replay.

\- Predictions, leaderboard and fan chat.

\- Optional Redis synchronization.



\### Match Engine — `engine.js`



The match engine processes individual deliveries and calculates:



\- Runs and wickets.

\- Legal deliveries and overs.

\- Extras.

\- Batter and bowler details.

\- Run rate.

\- Over and innings completion.

\- Delivery sequence numbers.



The simulator generates a new delivery approximately every 2.5 seconds when running.



\### Real-Time Delivery — `delivery.js`



The delivery layer manages WebSocket connections and broadcasts match updates. Clients can reconnect using their last received sequence number to retrieve missed deliveries.



\### AI Module — `ai.js`



The AI module supports:



\- Chat message moderation.

\- Ball commentary.

\- Match question classification and answers.

\- Conversational match assistance.

\- Innings summaries and highlights.



Provider order is Groq first, followed by Gemini when configured. A legacy custom OpenAI-compatible provider is also supported.



AI requests are kept separate from the core delivery simulation. Deterministic fallback behaviour is used where supported by the application.



\## 5. Database Design



The application uses SQLite for persistent storage.



| Table | Purpose |

|---|---|

| `users` | User accounts, password data and roles |

| `sessions` | Login sessions and expiry |

| `balls` | Persisted delivery records and match sequence |

| `picks` | User predictions and awarded points |

| `chat` | Fan chat messages |

| `attempts` | Chat rate-limit tracking |

| `results` | Completed match references |

| `summaries` | Saved innings summaries |

| `votes` | Match poll votes |

| `subscriptions` | Web Push subscription data |



The database stores match deliveries so the application can recover its latest state after a server restart.



\## 6. Main API Routes



| Method | Endpoint | Purpose |

|---|---|---|

| GET | `/api/health` | Server health |

| POST | `/api/auth/signup` | Register a fan |

| POST | `/api/auth/login` | User login |

| GET | `/api/auth/me` | Current user |

| POST | `/api/auth/logout` | End session |

| GET | `/api/matches` | List matches |

| GET | `/api/matches/:id/balls?since=100` | Retrieve delivery history |

| GET | `/api/matches/:id/leaderboard` | View leaderboard |

| GET | `/api/matches/:id/chat` | Retrieve chat |

| POST | `/api/matches/:id/chat` | Send a chat message |

| POST | `/api/matches/:id/predictions` | Submit a prediction |

| GET | `/api/matches/:id/predictions` | Retrieve user predictions |

| POST | `/api/matches/:id/ask` | Ask a match question |

| POST | `/api/matches/:id/assistant` | Conversational match assistant |

| POST | `/api/matches/:id/simulate` | Admin-only delivery simulation |



Additional routes support match history, summaries, polls, monitoring and push notifications.



\## 7. Real-Time Communication



The WebSocket endpoint is:



`/ws?matchId=demo\&since=100`



The sequence number helps clients resume from their last received delivery. The server supports historical replay and live delivery updates.



\## 8. Authentication and Security



\- Passwords are processed using Node.js cryptographic functions.

\- Login sessions are stored in SQLite.

\- Authenticated requests use Bearer tokens.

\- New registrations receive the fan role.

\- Administrative simulation is restricted to admin accounts.

\- Chat messages are rate-limited and screened.

\- AI moderation failures do not silently approve messages when moderation is configured.

\- Environment variables are used for optional provider credentials.

\- `.env` and generated databases must not be committed to the public repository.



\## 9. Testing



The project includes automated tests for core application behaviour.



Run:



```bash

npm test

npm run load

npm run cluster

```



The load test checks multiple WebSocket clients, delivery ordering and reconnect behaviour. The cluster test checks communication between local server processes.



Tests are local checks and do not replace testing on a public deployment.



\## 10. Deployment and Limitations



The application requires a Node.js host that supports WebSockets and persistent writable storage.



Redis is optional for cross-process event synchronization. SQLite is the current persistence layer; multi-host production deployments would require additional shared-database and operational validation.



The simulator uses fictional match data. AI provider availability depends on configured credentials, provider quotas and service availability.



Before a public production launch, additional security, accessibility, backup, monitoring and deployment checks are required.



\## 11. Source Code Structure



```text

Krikbuzz/

├── public/

│   ├── index.html

│   ├── style.css

│   ├── app.js

│   ├── match.js

│   ├── probability.js

│   └── sw.js

├── test/

├── server.js

├── engine.js

├── delivery.js

├── ai.js

├── admin.js

├── edge.js

├── package.json

├── .env.example

├── README.md

└── ARCHITECTURE.md

```



\## 12. Conclusion



Krikbuzz Live combines a real-time Node.js backend, persistent SQLite storage, WebSocket communication and optional AI services to provide an interactive simulated cricket experience. Its modular structure separates match processing, user management, real-time delivery and AI functionality.

