/**
 * The Edexcel International GCSE Religious Studies (Modular) subject content, Issue 1, August 2023.
 * Paper 1 = Unit 1: Beliefs and Values. Paper 2 = Unit 2: The Religious Community.
 * The topic picker and the turn directive use these ids; content/syllabus.md holds the full wording.
 */
export interface Topic { id: string; paper: 1 | 2; section: string; code: string; title: string }

export const SECTIONS: Array<{ paper: 1 | 2; id: string; title: string }> = [
  { paper: 1, id: "u1s1", title: "The Universe, Creation and the Place of Human Beings" },
  { paper: 1, id: "u1s2", title: "Life and Death" },
  { paper: 1, id: "u1s3", title: "Peace and Conflict" },
  { paper: 1, id: "u1s4", title: "Rights, Equality and Social Justice" },
  { paper: 2, id: "u2s1", title: "Origins and their Impact on the Community" },
  { paper: 2, id: "u2s2", title: "Celebration and Pilgrimage" },
  { paper: 2, id: "u2s3", title: "Worship and Practice" },
];

const t = (paper: 1 | 2, section: string, code: string, title: string): Topic => ({ id: `${section}-${code}`, paper, section, code, title });

export const TOPICS: Topic[] = [
  t(1, "u1s1", "1.1", "The Universe and the Place of Human Beings"),
  t(1, "u1s1", "1.2", "Human Nature and the Human Condition"),
  t(1, "u1s1", "1.3", "Selfishness, Greed, Ignorance and Sin"),
  t(1, "u1s1", "1.4", "Free Will, Determinism and Predestination"),
  t(1, "u1s1", "1.5", "Ultimate Reality"),
  t(1, "u1s1", "1.6", "Belief, Uncertainty and Unbelief"),
  t(1, "u1s1", "1.7", "The Problem of Evil and Suffering"),
  t(1, "u1s2", "2.1", "Death and Life After Death"),
  t(1, "u1s2", "2.2", "The Meaning and Purpose of Life"),
  t(1, "u1s2", "2.3", "Sanctity of Life, Abortion and Euthanasia"),
  t(1, "u1s2", "2.4", "Human Relationships"),
  t(1, "u1s2", "2.5", "Marriage and Partnership"),
  t(1, "u1s2", "2.6", "Divorce and Remarriage"),
  t(1, "u1s2", "2.7", "Family Structures and Responsibilities"),
  t(1, "u1s2", "2.8", "Childlessness and Celibacy"),
  t(1, "u1s3", "3.1", "Conflict and War"),
  t(1, "u1s3", "3.2", "Peace, Reconciliation and Forgiveness"),
  t(1, "u1s3", "3.3", "Bullying"),
  t(1, "u1s3", "3.4", "Sin and Crime"),
  t(1, "u1s3", "3.5", "Punishment"),
  t(1, "u1s3", "3.6", "Capital Punishment"),
  t(1, "u1s4", "4.1", "Human Rights"),
  t(1, "u1s4", "4.2", "Equal Rights and Equal Opportunities"),
  t(1, "u1s4", "4.3", "The Multi-ethnic Society and Racial Harmony"),
  t(1, "u1s4", "4.4", "The Multi-faith Society and Interfaith Relationships"),
  t(1, "u1s4", "4.5", "Relationships between Rich and Poor"),
  t(2, "u2s1", "1.1", "Religious Texts and Sources of Authority"),
  t(2, "u2s1", "1.2", "Founders and Leaders"),
  t(2, "u2s2", "2.1", "Festivals and Celebration"),
  t(2, "u2s2", "2.2", "Places of Pilgrimage"),
  t(2, "u2s3", "3.1", "Places of Worship"),
  t(2, "u2s3", "3.2", "Forms of Worship"),
];

export function topicById(id: string): Topic | undefined { return TOPICS.find((x) => x.id === id); }
export function sectionOf(topic: Topic) { return SECTIONS.find((s) => s.id === topic.section)!; }
/** "Paper 1, 2.3 Sanctity of Life, Abortion and Euthanasia (Section: Life and Death)" */
export function topicLabel(topic: Topic): string {
  return `Paper ${topic.paper}, ${topic.code} ${topic.title} (Section: ${sectionOf(topic).title})`;
}
