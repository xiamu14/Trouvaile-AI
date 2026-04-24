const GROUP_WORDS = ["工作", "朋友", "家人", "运动", "阅读", "旅行", "独处", "生活"];
const MOOD_WORDS = ["平静", "开心", "疲惫", "期待", "放松", "焦虑"];

export function extractCommonActions(messages: string[]) {
  const candidates = messages.flatMap(extractFromMessage);
  const counts = new Map<string, { count: number; firstIndex: number }>();

  candidates.forEach((candidate, index) => {
    const current = counts.get(candidate);

    counts.set(candidate, {
      count: (current?.count ?? 0) + 1,
      firstIndex: current?.firstIndex ?? index,
    });
  });

  return Array.from(counts.entries())
    .sort(([, a], [, b]) => b.count - a.count || a.firstIndex - b.firstIndex)
    .slice(0, 3)
    .map(([action]) => action);
}

function extractFromMessage(message: string) {
  const actions: string[] = [];

  if (/(本月|这个月|月).*(记录|看看|查找|搜索)/.test(message)) {
    actions.push("本月记录");
  }

  for (const group of GROUP_WORDS) {
    if (message.includes(group)) {
      actions.push(group === "工作" ? "工作进展" : `${group}记录`);
    }
  }

  for (const mood of MOOD_WORDS) {
    if (message.includes(mood)) {
      actions.push(`${mood}时刻`);
    }
  }

  if (/(删除|删掉|移除)/.test(message)) {
    actions.push("删除记录");
  }

  if (/(修改|更新|改成)/.test(message)) {
    actions.push("修改记录");
  }

  if (!actions.length && message.length <= 10) {
    actions.push(message);
  }

  return actions.map((action) => action.replace(/[，。,.!?！？\s]/g, "")).filter(Boolean);
}
