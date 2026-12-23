# RateReady
A credit score coach. It does not calculate or predict a real score.

## Run it (Node 20.6+ and MongoDB)
1. `cd server && cp .env.example .env` (put in your MongoDB connection string and a secret)
2. `npm install && npm test && npm start`
3. In a second terminal: `cd web && npm install && npm run dev`
4. Open http://localhost:3000

## Flow
Page (web) -> API (server/index.js) -> rules (server/rules.js) -> MongoDB

## Demo
- Aman: sign up and add nothing. He sees the starter plan.
- Riya: add a card, limit 100000, owed 80000, overdue 5000. Then plan with 15000.

## Not built yet
Due date reminders, bureau data, analytics, rate limiting, password reset.
