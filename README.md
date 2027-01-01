# MOP TODO

**One team. One task list. Zero excuses.**

MOP TODO is a simple, shared task management application designed to help a small team stay organized, track daily work, and keep everyone accountable.

Select your profile, enter your PIN, and get straight to work.

---

## Features

- **Personal Profiles** – Select your profile to access your workspace.
- **PIN Authentication** – Secure profile access using individual PINs.
- **Shared Tasks** – Collaborate through a common task list.
- **Task Management** – Create, complete, and manage daily tasks.
- **Drag & Drop Prioritization** – Manually rearrange tasks to bring important work to the top.
- **Dashboard Overview** – Track total, pending, and completed tasks.
- **Progress Tracking** – Visualize overall task completion.
- **Task Filters** – Switch between All, Active, and Completed tasks.
- **Minimal UI** – A clean interface focused on getting things done.

## Tech Stack

| Technology | Purpose |
|---|---|
| React + Vite | Frontend |
| Supabase | Backend and database |
| Supabase Edge Functions | Server-side authentication |
| CSS | Styling |

## Getting Started

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd mop-todo
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Add your actual Supabase project credentials.

### 4. Start the development server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

## Backend

MOP TODO uses Supabase for:

- Database storage
- Shared task synchronization
- Profile management
- PIN-based profile authentication through an Edge Function

Configure your Supabase project and deploy the required Edge Functions before using the application.

**Note:** Never commit your `.env` file or expose private Supabase secrets.

## Project Structure

```text
mop-todo/
│
├── public/
├── src/
│   ├── components/
│   ├── assets/
│   ├── App.jsx
│   └── main.jsx
│
├── .env
├── .gitignore
├── index.html
├── package.json
└── vite.config.js
```

*The structure above illustrates the general project organization.*

## Purpose

MOP TODO is built around a simple idea:

**Know who's working, know what's pending, and get things done.**

No complicated project management tools. Just a shared space to organize work and stay productive.

---

<p align="center">
  <b>MOP TODO</b><br/>
  Built for the team. Driven by tasks. 
</p>