export const CATEGORIES = ["General", "Work", "Study", "Personal", "Health"];
export const PRIORITIES = ["Low", "Medium", "High"];
export const STATUSES = ["Pending", "In Progress", "Completed"];
export const RECURRENCES = ["None", "Daily", "Weekly", "Monthly"];

export const CATEGORY_COLORS = {
  General: { bg: "#eef2ff", text: "#4338ca" },
  Work: { bg: "#e0f2fe", text: "#0369a1" },
  Personal: { bg: "#fce7f3", text: "#be185d" },
  Study: { bg: "#fef3c7", text: "#b45309" },
  Health: { bg: "#dcfce7", text: "#15803d" },
};

export const PRIORITY_COLORS = {
  Low: "#22c55e",
  Medium: "#f59e0b",
  High: "#ef4444",
};

export const STATUS_COLORS = {
  Completed: "#22c55e",
  "In Progress": "#6366f1",
  Pending: "#f59e0b",
};

export const getLocalDateStr = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const isOverdue = (task) => {
  if (!task?.dueDate || task.status === "Completed") return false;
  return task.dueDate < getLocalDateStr();
};

export const parseTags = (tagsStr) =>
  String(tagsStr || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Parses natural-language shortcuts inside a quick-add task string:
 *   !high / !medium / !low
 *   #study / #work / #personal / #health / #general
 *   @today / @tomorrow / @nextweek
 *   ~45m / ~2h
 */
export const parseSmartTask = (rawInput) => {
  let text = rawInput || "";
  let priority = "Medium";
  let category = "General";
  let dueDate = "";
  let estimatedMinutes = 30;
  const extractedTags = [];

  text = text.replace(/!(high|medium|low)\b/gi, (_, p) => {
    priority = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    return "";
  });

  text = text.replace(/#([a-z0-9_-]+)/gi, (_, tag) => {
    const matchedCat = CATEGORIES.find((c) => c.toLowerCase() === tag.toLowerCase());
    if (matchedCat) category = matchedCat;
    else extractedTags.push(tag.toLowerCase());
    return "";
  });

  text = text.replace(/@(today|tomorrow|nextweek)\b/gi, (_, when) => {
    const dt = new Date();
    const w = when.toLowerCase();
    if (w === "tomorrow") dt.setDate(dt.getDate() + 1);
    else if (w === "nextweek") dt.setDate(dt.getDate() + 7);
    dueDate = getLocalDateStr(dt);
    return "";
  });

  text = text.replace(/~(\d+)\s*(m|min|h|hr)\b/gi, (_, num, unit) => {
    const val = Number(num);
    estimatedMinutes = unit.toLowerCase().startsWith("h") ? val * 60 : val;
    return "";
  });

  return {
    title: text.replace(/\s+/g, " ").trim(),
    priority,
    category,
    dueDate,
    estimatedMinutes: Math.max(5, Math.min(1440, estimatedMinutes)),
    tags: extractedTags.join(", "),
  };
};
