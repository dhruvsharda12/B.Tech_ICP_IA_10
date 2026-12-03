export const DEFAULT_SKILLS = [
  { name: 'React', category: 'Frontend', aliases: ['React.js', 'ReactJS'] },
  { name: 'TypeScript', category: 'Frontend', aliases: ['TS'] },
  { name: 'JavaScript', category: 'Frontend', aliases: ['JS', 'ES6'] },
  { name: 'Tailwind CSS', category: 'Frontend', aliases: ['Tailwind'] },
  { name: 'Next.js', category: 'Frontend', aliases: ['NextJS'] },
  { name: 'Node.js', category: 'Backend', aliases: ['Node', 'Express'] },
  { name: 'Python', category: 'Backend', aliases: ['Py', 'FastAPI', 'Django'] },
  { name: 'MongoDB', category: 'Database', aliases: ['Mongo', 'Mongoose'] },
  { name: 'PostgreSQL', category: 'Database', aliases: ['Postgres', 'SQL'] },
  { name: 'Redis', category: 'Database', aliases: ['Upstash'] },
  { name: 'PyTorch', category: 'ML/AI', aliases: ['Torch'] },
  { name: 'LangChain', category: 'ML/AI', aliases: ['LLM', 'RAG'] },
  { name: 'TensorFlow', category: 'ML/AI', aliases: ['TF'] },
  { name: 'Figma', category: 'Design', aliases: ['UI/UX', 'Prototyping'] },
  { name: 'Framer Motion', category: 'Design', aliases: ['Motion'] },
  { name: 'React Native', category: 'Mobile', aliases: ['Expo'] },
  { name: 'Flutter', category: 'Mobile', aliases: ['Dart'] },
  { name: 'Docker', category: 'DevOps', aliases: ['Containers'] },
  { name: 'Kubernetes', category: 'DevOps', aliases: ['K8s'] },
  { name: 'Product Pitching', category: 'Pitch/PM', aliases: ['Storytelling', 'PM'] },
];

export function createSkillsService({ Skill }) {
  async function ensureDefaults() {
    const count = await Skill.estimatedDocumentCount();
    if (count > 0) return;
    await Skill.insertMany(DEFAULT_SKILLS, { ordered: false }).catch(() => {});
  }

  async function list({ search = '', category = '' } = {}) {
    await ensureDefaults();
    const query = {};
    if (category) query.category = category;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      query.$or = [{ name: regex }, { aliases: regex }, { category: regex }];
    }
    const items = await Skill.find(query).sort({ category: 1, name: 1 }).lean();
    return items.map((s) => ({
      id: String(s._id),
      name: s.name,
      category: s.category,
      aliases: s.aliases ?? [],
    }));
  }

  return { list, ensureDefaults };
}
