export const DEFAULT_GROUP_TAGS = ["学习", "创造", "锻炼", "生活", "美食", "摄影"] as const;
export const UNKNOWN_GROUP_LABEL = "unknown";
export const UNKNOWN_GROUP_DISPLAY = "未分组";
export const DEFAULT_MOOD_TAGS = [
  "激动",
  "开心",
  "放松",
  "期待",
  "成就感",
  "释然",
  "疲惫",
  "难过",
  "遗憾",
  "平静",
] as const;
export const MAX_MOOD_TAGS = 20;
export const MOOD_COLOR_PALETTE = {
  violet: "oklch(0.8 0.193 280)",
  blue: "oklch(0.8 0.193 254.9)",
  cyan: "oklch(0.8 0.193 220)",
  teal: "oklch(0.8 0.193 180)",
  green: "oklch(0.8 0.193 140)",
  yellow: "oklch(0.8 0.193 100)",
  orange: "oklch(0.8 0.193 60)",
  coral: "oklch(0.8 0.193 20)",
  pink: "oklch(0.8 0.193 0)",
} as const;
export const DEFAULT_MOOD_TAG_COLORS = {
  激动: MOOD_COLOR_PALETTE.coral,
  开心: MOOD_COLOR_PALETTE.pink,
  放松: MOOD_COLOR_PALETTE.teal,
  期待: MOOD_COLOR_PALETTE.orange,
  成就感: MOOD_COLOR_PALETTE.green,
  释然: MOOD_COLOR_PALETTE.teal,
  疲惫: MOOD_COLOR_PALETTE.blue,
  难过: MOOD_COLOR_PALETTE.cyan,
  遗憾: MOOD_COLOR_PALETTE.yellow,
  平静: MOOD_COLOR_PALETTE.violet,
} as const;
export const DEFAULT_MOOD_TAG_COLOR = MOOD_COLOR_PALETTE.violet;
