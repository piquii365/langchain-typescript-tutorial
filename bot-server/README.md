# ZHD Consulting — Bot Server

This repository contains the server part of the ZHD Consulting RAG chat agent project — a Fastify/TypeScript backend that hosts agents, document ingestion and retrieval (Chroma), and integrations with LLM and model providers.

Contents

- `src/` — server source code (agents, APIs, knowledge ingestion, memory, config)
- `docker-compose.yml` — local helper for Chroma vector DB

Quick links

- Client: ../bot-client

Prerequisites

- Node.js 18+ and npm/yarn/pnpm
- Redis (optional but recommended for session/checkpointing)
- Chroma for vector store (docker-compose included)

Environment
Create a `.env` file in `bot-server/` with the following variables (example values shown):

OPENAI_API_KEY=sk-your-openai-key
OPENAI_API_BASE_URL=https://api.openai.com/v1
PORT=3000
SESSION_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
REDIS_URL=redis://localhost:6379
MAX_AGENT_ITERATIONS=5
LANGCHAIN_TRACING_V2=false
LANGCHAIN_API_KEY=
TAVILY_API_KEY=tvly-your-tavily-key
TAVILY_API_BASE_URL=https://api.tavily.com/v1
OPENWEATHER_API_KEY=your-openweather-key
HUGGINGFACE_API_KEY=hf_your_hf_key
CHROMA_URL=http://localhost:8000

Notes

- The server validates environment variables at startup and will exit if required values are missing or invalid.
- Some API keys are validated to specific prefixes (e.g. `sk-` for OpenAI, `hf_` for HuggingFace, `tvly-` for Tavily).

Local development

1. Install dependencies for both server and client (from repository root):

```bash
cd bot-server
npm install
cd ../bot-client
npm install
```

2. Start Chroma locally (for vector storage):

```bash
cd bot-server
docker compose up -d
```

3. Run the server in watch mode:

```bash
cd bot-server
npm run dev
```

4. Run the client (development):

```bash
cd ../bot-client
npm run dev
```

Build & Production

- Build the server: `npm run build` (outputs `dist/`)
- Start the server: `npm start` (runs `node dist/index.js`)
- Build the client: `cd bot-client && npm run build`

Docker / Services

- The included `docker-compose.yml` will start a Chroma instance on port `8000` and mount `chroma_data` for persistence.

Testing & Linting

- Server tests: `npm run test` (uses Vitest)
- Client lint: `cd bot-client && npm run lint`

Project structure (high level)

- `src/agents/` — agent implementations (RAG, simple, human-in-the-loop)
- `src/api/` — HTTP routes and API handlers
- `src/knowledge/` — ingestion pipeline, retrievers, stores
- `src/memory/` — long-term and context memory management
- `src/config/` — env and config helpers

Contributing

- Follow existing TypeScript style. Run `npm run lint` and `npm run typecheck` before PRs.

Where to look first

- [src/index.ts](src/index.ts) — server entrypoint
- [src/run-agent.ts](src/run-agent.ts) — agent runner
- [src/config/env.config.ts](src/config/env.config.ts) — environment schema and required variables

License & Contact

- Author: B. Nyakabau
- License: ISC
