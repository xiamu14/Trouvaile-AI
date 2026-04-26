import {
  addMonths,
  getMonthBounds,
  getTodayParts,
  localPartsToUtcIso,
  pad2,
} from "@/lib/events/date";
import type { CreateEventInput, EventFilters } from "@/lib/events/validators";
import { DEFAULT_MOOD_TAGS } from "@/lib/tags/constants";

const GROUPS = ["家人", "朋友", "工作", "独处", "旅行", "阅读", "运动", "生活"];

export function detectIntent(message: string) {
  if (/(删除|删掉|移除)/.test(message)) {
    return "delete";
  }

  if (/(修改|改成|更新|编辑)/.test(message)) {
    return "update";
  }

  if (/(筛选|查找|看看|搜索|找一下|有哪些|所有)/.test(message)) {
    return "filter";
  }

  return "create";
}

export function parseCreateEvent(
  message: string,
  timezone: string,
  now = new Date(),
): CreateEventInput {
  const localDate = parseLocalDate(message, timezone, now);
  const localTime = parseLocalTime(message) ?? formatLocalTime(now, timezone);
  const occurredAt = localPartsToUtcIso(localDate, localTime, timezone);
  const content = cleanupContent(message);

  return {
    content,
    occurredAt,
    localDate,
    localTime,
    timezone,
    groupLabel: parseLabel(message, "group") ?? inferGroup(message),
    moodLabel: parseLabel(message, "mood") ?? inferMood(message),
  };
}

export function parseFilters(
  message: string,
  timezone: string,
  selectedMonth?: string,
): EventFilters {
  const month = parseMonth(message, timezone, selectedMonth);
  const bounds = month ? getMonthBounds(month) : null;

  return {
    month,
    from: bounds?.from,
    to: bounds?.to,
    groupLabels: GROUPS.filter((group) => message.includes(group)),
    moodLabels: DEFAULT_MOOD_TAGS.filter((mood) => message.includes(mood)),
    query: parseQuery(message) ?? parseReferenceText(message),
  };
}

export function parseUpdatePatch(message: string, timezone: string) {
  const content = parseUpdateContent(message);
  const groupLabel = parseLabel(message, "group");
  const moodLabel = parseLabel(message, "mood");
  const localDate = hasDateSignal(message) ? parseLocalDate(message, timezone) : undefined;
  const localTime = hasTimeSignal(message) ? parseLocalTime(message) : undefined;

  return {
    ...(content ? { content } : {}),
    ...(groupLabel ? { groupLabel } : {}),
    ...(moodLabel ? { moodLabel } : {}),
    ...(localDate ? { localDate } : {}),
    ...(localTime ? { localTime } : {}),
    ...(localDate && localTime
      ? { occurredAt: localPartsToUtcIso(localDate, localTime, timezone), timezone }
      : {}),
  };
}

export function getInvalidationMonth(localDate: string) {
  return localDate.slice(0, 7);
}

function parseLocalDate(message: string, timezone: string, now = new Date()) {
  const today = getLocalDateParts(now, timezone);
  const base = new Date(Date.UTC(today.year, today.month - 1, today.day));

  if (message.includes("前天")) {
    base.setUTCDate(base.getUTCDate() - 2);
    return formatDate(base);
  }

  if (message.includes("昨天")) {
    base.setUTCDate(base.getUTCDate() - 1);
    return formatDate(base);
  }

  if (message.includes("明天")) {
    base.setUTCDate(base.getUTCDate() + 1);
    return formatDate(base);
  }

  const monthDay = /(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/.exec(message);
  if (monthDay) {
    return `${today.year}-${pad2(Number(monthDay[1]))}-${pad2(Number(monthDay[2]))}`;
  }

  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(message);
  if (iso) {
    return `${iso[1]}-${pad2(Number(iso[2]))}-${pad2(Number(iso[3]))}`;
  }

  return formatDate(base);
}

function parseMonth(message: string, timezone: string, selectedMonth?: string) {
  const today = getTodayParts(timezone);
  const baseMonth = selectedMonth ?? `${today.year}-${pad2(today.month)}`;

  if (message.includes("上个月")) {
    return addMonths(baseMonth, -1);
  }

  if (message.includes("下个月")) {
    return addMonths(baseMonth, 1);
  }

  if (message.includes("这个月") || message.includes("本月")) {
    return baseMonth;
  }

  const matched = /(\d{1,2})\s*月/.exec(message);
  if (matched) {
    return `${today.year}-${pad2(Number(matched[1]))}`;
  }

  return undefined;
}

function parseLocalTime(message: string) {
  const matched =
    /(凌晨|早上|上午|中午|下午|晚上)\s*(\d{1,2})(?:[:：点](\d{1,2})?)?|(\d{1,2})\s*[:：点]\s*(\d{1,2})?/u.exec(
      message,
    );
  if (!matched) {
    return null;
  }

  const period = matched[1] ?? "";
  let hour = Number(matched[2] ?? matched[4]);
  const minute = Number(matched[3] ?? matched[5] ?? 0);

  if ((period === "下午" || period === "晚上") && hour < 12) {
    hour += 12;
  }

  if (period === "中午" && hour < 11) {
    hour += 12;
  }

  return `${pad2(hour)}:${pad2(minute)}`;
}

function getLocalDateParts(date: Date, timezone: string) {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .split("-");

  return { year: Number(year), month: Number(month), day: Number(day) };
}

function formatLocalTime(date: Date, timezone: string) {
  const [hour, minute] = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .split(":");

  return `${hour}:${minute}`;
}

function parseLabel(message: string, type: "group" | "mood") {
  const labels = type === "group" ? ["分组", "group"] : ["情绪", "mood"];
  const pattern = new RegExp(
    `(?:${labels.join("|")})[是为放到:：\\s]*([\\u4e00-\\u9fa5A-Za-z0-9_-]{1,12})`,
  );
  return pattern.exec(message)?.[1];
}

function inferGroup(message: string) {
  return GROUPS.find((group) => message.includes(group)) ?? "生活";
}

function inferMood(message: string) {
  if (/(激动|兴奋|太好了|冲)/u.test(message)) {
    return "激动";
  }

  if (/(开心|高兴|快乐|好开心|笑)/u.test(message)) {
    return "开心";
  }

  if (/(上线|发布|封版|完成|达成|通过|解决|搞定|成功|交付|里程碑)/u.test(message)) {
    return "成就感";
  }

  if (/(期待|准备|计划|报名|预约|等着|盼)/u.test(message)) {
    return "期待";
  }

  if (/(释然|放下|想开|松了一口气)/u.test(message)) {
    return "释然";
  }

  if (/(轻松|放松|散步|休息|舒服|惬意)/u.test(message)) {
    return "放松";
  }

  if (/(累|疲惫|困|熬夜|耗尽)/u.test(message)) {
    return "疲惫";
  }

  if (/(难过|伤心|低落|失落)/u.test(message)) {
    return "难过";
  }

  if (/(遗憾|错过|可惜|后悔)/u.test(message)) {
    return "遗憾";
  }

  return DEFAULT_MOOD_TAGS.find((mood) => message.includes(mood)) ?? "平静";
}

function parseQuery(message: string) {
  const quoted = /[「“"](.+?)[」”"]/.exec(message);
  return quoted?.[1];
}

function parseReferenceText(message: string) {
  const reference = message.split(/改成|修改为|更新为|内容是|内容改成/u)[0] ?? message;
  const cleaned = reference
    .replace(/(删除|删掉|移除|修改|改成|更新|编辑|这条|那条|记录|事件|帮我|请)/gu, "")
    .replace(/(分组|情绪)[是为放到:：\s]*[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/gu, "")
    .replace(/(今天|昨天|前天|明天|这个月|本月|上个月|下个月|今晚|晚上|下午|上午|早上|中午)/gu, "")
    .trim();

  return cleaned.length >= 2 ? cleaned : undefined;
}

function parseUpdateContent(message: string) {
  const matched = /(?:改成|修改为|更新为|内容是|内容改成)[:：\s]*(.+)$/u.exec(message);
  return matched?.[1]
    ?.replace(/(分组|情绪)[是为放到:：\s]*[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/gu, "")
    .trim();
}

function hasDateSignal(message: string) {
  return /(今天|昨天|前天|明天|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*月\s*\d{1,2}\s*[日号])/.test(
    message,
  );
}

function hasTimeSignal(message: string) {
  return /(凌晨|早上|上午|中午|下午|晚上|\d{1,2}[:：点]\d{0,2})/.test(message);
}

function cleanupContent(message: string) {
  return message
    .replace(/^(帮我)?(记录|记下|新增|添加)[:：\s]*/u, "")
    .replace(/分组[是为放到:：\s]*[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/gu, "")
    .replace(/情绪[是为放到:：\s]*[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/gu, "")
    .trim();
}

function formatDate(date: Date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}
