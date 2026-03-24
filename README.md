# DasFace — Gedolim & Rabbeim Recognition Academy

A gamified flashcard app for learning to recognize Gedolim, Roshei Yeshiva, Admorim, and historical Jewish figures.

## 🎯 Features

- **Quiz Mode** — Photo-to-name multiple choice quizzes
- **Learn Mode** — Browse Gedolim profiles with bios and quotes
- **Spaced Repetition** — SM-2 algorithm for optimal retention
- **Content Packs** — Downloadable category packs (by era, region, kehilla)
- **Classroom Mode** — Teacher-managed leaderboards for schools
- **User Submissions** — Community-sourced photos with moderation
- **Offline Support** — Full functionality without internet

## 📱 Tech Stack

### Mobile App (React Native + Expo)
- TypeScript
- Expo Router for navigation
- Zustand for state management
- WatermelonDB for offline storage

### Backend (Railway)
- Hono (lightweight Node.js server)
- Prisma ORM
- PostgreSQL database
- S3-compatible storage for photos

## 🚀 Getting Started

### Prerequisites
- Node.js 20+
- npm or pnpm
- Expo CLI (`npm install -g expo-cli`)
- Railway account (for backend)

### Mobile App Setup

```bash
# Install dependencies
npm install

# Start development server
npm start

# Run on iOS simulator
npm run ios

# Run on Android emulator
npm run android
```

### Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Copy env file
cp .env.example .env
# Edit .env with your Railway PostgreSQL URL and S3 credentials

# Push database schema
npm run db:push

# Generate Prisma client
npm run db:generate

# Start development server
npm run dev
```

### Deploy Backend to Railway

1. Create new Railway project
2. Add PostgreSQL service
3. Link this repo's `/backend` directory
4. Set environment variables from `.env.example`
5. Deploy

## 📁 Project Structure

```
dasface/
├── app/                    # Expo Router screens
├── src/
│   ├── components/         # Reusable UI components
│   ├── screens/            # Screen components
│   ├── lib/                # Business logic & API
│   ├── types/              # TypeScript definitions
│   └── hooks/              # Custom React hooks
├── backend/
│   ├── src/                # Hono API server
│   └── prisma/             # Database schema
├── docs/
│   └── TECHNICAL_SPEC.md   # Full technical specification
└── content/                # Gedolim JSON data (for seeding)
```

## 🔑 Environment Variables

### Mobile App (.env)
```
EXPO_PUBLIC_API_URL=https://your-backend.railway.app
```

### Backend (.env)
```
DATABASE_URL=postgresql://...
S3_ENDPOINT=https://...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET=dasface-photos
PORT=3000
```

## 📊 API Endpoints

### Gedolim
- `GET /api/gedolim` — List all approved Gedolim
- `GET /api/gedolim/:id` — Get single Gadol

### Packs
- `GET /api/packs` — List published packs
- `GET /api/packs/:id` — Get pack with Gedolim

### User
- `POST /api/users/anonymous` — Create anonymous user
- `GET /api/users/:id/stats` — Get user statistics
- `POST /api/users/:id/progress` — Update quiz progress
- `GET /api/users/:id/review-queue` — Get Gedolim due for review

### Submissions
- `POST /api/submissions/upload-url` — Get presigned upload URL
- `POST /api/submissions` — Submit new Gadol for review
- `GET /api/submissions/user/:userId` — List user's submissions

### Classroom
- `POST /api/classrooms` — Create classroom
- `POST /api/classrooms/join` — Join with code
- `GET /api/classrooms/:id/leaderboard` — Get rankings

## 🎨 Content Guidelines

### Photo Requirements
- Minimum 800x800px
- Face clearly visible
- Clean background preferred
- Must have usage permission

### Submission Review
All user submissions go through moderation:
1. User uploads photo + metadata
2. Admin reviews in dashboard
3. If approved, added to specified pack
4. Submitter notified of decision

## 📄 License

Proprietary — All rights reserved.

## 👨‍💻 Contact

Developer: developer@strangervoice.net
