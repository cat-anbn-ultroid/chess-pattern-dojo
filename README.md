# PatternDojo — $0 Forever Chess Pattern Recognition Engine

Zero-lag React + TypeScript + Lichess Chessground + Stockfish WASM + FSRS Spaced Repetition + Supabase + Free AI Coach, pre-loaded with your cleaned **12 Personal Blunder Archetypes** and **2,885 puzzles**.

## 1. Run Locally (2 Minutes)
```bash
npm install
npm run dev
```
> `npm install` automatically copies Stockfish's `lite-single` WebAssembly build into `public/stockfish/` so live evals run directly inside your browser with zero server lag.

## 2. Optional: Enable Permanent Supabase Cloud Sync ($0 Forever)
1. Create a free project at **supabase.com**.
2. Open **SQL Editor -> New Query**, paste `supabase/schema.sql`, and click **Run**.
3. Upload your data once (locally or in Colab):
   ```bash
   pip install supabase
   python supabase/seed_supabase.py
   ```
4. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

*(Without Supabase env vars, the app still works immediately using the bundled `/public/data/` JSON and browser `localStorage`.)*

## 3. Deploy Free Forever on Render Static Sites (Zero Cold Starts)
1. Push this folder to a GitHub repository.
2. Go to **dashboard.render.com -> New -> Static Site** (NOT Web Service).
3. Connect your repo:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. (Optional) Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Environment**.
5. Click **Create Static Site** — live in ~2 minutes with global CDN and zero sleep delays.

## 4. Turn On the Free Grounded AI Coach
Click **AI & Sync** in the top-right corner of the app and paste a free API key from **Groq** (`console.groq.com`) or **Google AI Studio** (`aistudio.google.com`). Every explanation is cached by `(FEN + move_played)` so you never wait or spend quota twice.
