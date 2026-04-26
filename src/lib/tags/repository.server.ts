import "@tanstack/react-start/server-only";
import { and, asc, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { z } from "zod";

import { env } from "@/env/server";
import { db } from "@/lib/db";
import { groupTag, lifeEvent } from "@/lib/db/schema";
import {
  DEFAULT_GROUP_TAGS,
  DEFAULT_MOOD_TAGS,
  MAX_MOOD_TAGS,
  UNKNOWN_GROUP_DISPLAY,
  UNKNOWN_GROUP_LABEL,
} from "@/lib/tags/constants";
export { UNKNOWN_GROUP_DISPLAY, UNKNOWN_GROUP_LABEL } from "@/lib/tags/constants";

export interface TagOption {
  type: "group" | "mood";
  label: string;
  value: string;
}

const groupTagScoreSchema = z.object({
  scores: z.array(
    z.object({
      label: z.string(),
      score: z.number().min(0).max(100),
    }),
  ),
});

export async function ensureDefaultGroupTags(userId: string) {
  const existing = await listGroupTags(userId);
  if (existing.length) {
    return existing;
  }

  await db.insert(groupTag).values(
    DEFAULT_GROUP_TAGS.map((name) => ({
      id: crypto.randomUUID(),
      userId,
      name,
    })),
  );

  return listGroupTags(userId);
}

export async function listGroupTags(userId: string) {
  const rows = await db
    .select()
    .from(groupTag)
    .where(eq(groupTag.userId, userId))
    .orderBy(asc(groupTag.createdAt), asc(groupTag.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function createGroupTag(userId: string, name: string) {
  await ensureDefaultGroupTags(userId);

  const normalizedName = normalizeTagName(name);
  const existing = await db
    .select()
    .from(groupTag)
    .where(and(eq(groupTag.userId, userId), eq(groupTag.name, normalizedName)))
    .limit(1);

  if (existing[0]) {
    return { created: false, tag: existing[0], tags: await listGroupTags(userId) };
  }

  const [tag] = await db
    .insert(groupTag)
    .values({
      id: crypto.randomUUID(),
      userId,
      name: normalizedName,
    })
    .returning();

  return { created: true, tag, tags: await listGroupTags(userId) };
}

export async function resolveGroupLabelForContent(userId: string, content: string) {
  const tags = await ensureDefaultGroupTags(userId);
  const llmMatched = await scoreGroupTagsWithLlm(
    content,
    tags.map((tag) => tag.name),
  );
  if (llmMatched) {
    console.info("[group-tag-match] selected by llm", {
      userId,
      content,
      selected: llmMatched,
    });
    return llmMatched;
  }

  const matched = tags.find((tag) => content.includes(tag.name));
  console.info("[group-tag-match] selected by fallback", {
    userId,
    content,
    selected: matched?.name ?? UNKNOWN_GROUP_LABEL,
    reason: matched ? "exact-content-match" : "no-llm-match-and-no-exact-match",
  });

  return matched?.name ?? UNKNOWN_GROUP_LABEL;
}

export async function listMoodTags(userId: string) {
  const rows = await db
    .selectDistinct({ moodLabel: lifeEvent.moodLabel })
    .from(lifeEvent)
    .where(
      and(
        eq(lifeEvent.userId, userId),
        isNull(lifeEvent.deletedAt),
        isNotNull(lifeEvent.moodLabel),
        ne(lifeEvent.moodLabel, ""),
      ),
    )
    .orderBy(lifeEvent.moodLabel)
    .limit(MAX_MOOD_TAGS);

  const existing = rows.flatMap((row) => (row.moodLabel ? [row.moodLabel] : []));
  return [...new Set([...DEFAULT_MOOD_TAGS, ...existing])].slice(0, MAX_MOOD_TAGS);
}

export async function resolveMoodLabelForStorage(
  userId: string,
  moodLabel: string | null | undefined,
  confidence = 0,
) {
  const normalized = moodLabel?.trim();
  if (!normalized) {
    return "平静";
  }

  if (DEFAULT_MOOD_TAGS.includes(normalized as (typeof DEFAULT_MOOD_TAGS)[number])) {
    return normalized;
  }

  const existingMoodTags = await listMoodTags(userId);
  if (existingMoodTags.includes(normalized)) {
    return normalized;
  }

  if (confidence >= 0.85 && existingMoodTags.length < MAX_MOOD_TAGS) {
    return normalized.slice(0, 8);
  }

  return "平静";
}

export async function listSearchTagOptions(userId: string): Promise<TagOption[]> {
  const [groupTags, moodTags] = await Promise.all([
    ensureDefaultGroupTags(userId),
    listMoodTags(userId),
  ]);

  return [
    ...groupTags.map((tag) => ({ type: "group" as const, label: tag.name, value: tag.name })),
    { type: "group" as const, label: UNKNOWN_GROUP_DISPLAY, value: UNKNOWN_GROUP_LABEL },
    ...moodTags.map((mood) => ({ type: "mood" as const, label: mood, value: mood })),
  ];
}

export function normalizeGroupLabelForDisplay(groupLabel: string | null) {
  return groupLabel === UNKNOWN_GROUP_LABEL ? UNKNOWN_GROUP_DISPLAY : groupLabel;
}

function normalizeTagName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

async function scoreGroupTagsWithLlm(content: string, groupTags: string[]) {
  if (!env.OPENROUTER_API_KEY?.trim() || !groupTags.length) {
    console.info("[group-tag-match] skip llm", {
      content,
      groupTags,
      reason: !env.OPENROUTER_API_KEY?.trim() ? "missing-openrouter-key" : "empty-group-tags",
    });
    return null;
  }

  const candidates = [...groupTags, UNKNOWN_GROUP_LABEL];
  console.info("[group-tag-match] request llm", { content, candidates });

  try {
    const response = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "content-type": "application/json",
        "http-referer": env.VITE_BASE_URL,
        "x-title": "Trouvaile",
      },
      body: JSON.stringify({
        model: env.OPENROUTER_MODEL,
        messages: [
          {
            role: "system",
            content:
              '你只负责给生活事件匹配一个分组。必须只返回严格 JSON，不要使用 Markdown，不要解释。返回格式必须是 {"scores":[{"label":"候选分组","score":0}]}。对每个候选分组给 0-100 分；如果都不合适，unknown 分数最高。',
          },
          {
            role: "user",
            content: JSON.stringify({
              event: content,
              candidateLabels: candidates,
              requiredOutputShape: { scores: candidates.map((label) => ({ label, score: 0 })) },
            }),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0,
      }),
    });

    if (!response.ok) {
      console.warn("[group-tag-match] llm request failed", {
        content,
        candidates,
        status: response.status,
        body: await response.text(),
      });
      return null;
    }

    const payload = await response.json();
    const rawContent = payload?.choices?.[0]?.message?.content;
    if (typeof rawContent !== "string") {
      console.warn("[group-tag-match] llm returned no content", { content, candidates, payload });
      return null;
    }

    const parsed = groupTagScoreSchema.safeParse(JSON.parse(cleanJsonContent(rawContent)));
    if (!parsed.success) {
      console.warn("[group-tag-match] parse scores failed", {
        content,
        candidates,
        rawContent,
        issues: parsed.error.issues,
      });
      return null;
    }

    const allowed = new Set(candidates);
    const scores = parsed.data.scores
      .filter((score) => allowed.has(score.label))
      .sort((a, b) => b.score - a.score);
    const highest = scores[0];
    console.info("[group-tag-match] llm scores", {
      content,
      candidates,
      rawContent,
      scores,
      selected: highest?.label ?? null,
    });

    return highest?.label ?? null;
  } catch (error) {
    console.warn("[group-tag-match] llm scoring crashed", {
      content,
      candidates,
      error,
    });
    return null;
  }
}

function cleanJsonContent(content: string) {
  return content
    .trim()
    .replace(/^```(?:json)?/u, "")
    .replace(/```$/u, "")
    .trim();
}
