import { createEnv } from "@t3-oss/env-core";
import * as z from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.url(),
    VITE_BASE_URL: z.url().default("http://localhost:3000"),
    BETTER_AUTH_SECRET: z.string().min(1),

    // OAuth2 providers, optional, update as needed
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),

    // OpenRouter, OpenAI-compatible chat completions API.
    OPENROUTER_API_KEY: z.string().optional(),
    OPENROUTER_BASE_URL: z.url().default("https://openrouter.ai/api/v1"),
    OPENROUTER_MODEL: z.string().default("anthropic/claude-3.5-sonnet"),
  },
  runtimeEnv: process.env,
});
