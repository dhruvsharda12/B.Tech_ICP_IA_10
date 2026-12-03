import { useState } from 'react';
import { useGithubSkillImport, useSkills } from '../../features/profiles/queries.js';

export default function SkillPicker({ value = [], onChange }) {
  const [search, setSearch] = useState('');
  const [ghUser, setGhUser] = useState('');
  const skillsQuery = useSkills(search);
  const ghImport = useGithubSkillImport();

  const items = skillsQuery.data?.items ?? [];
  const selectedMap = new Map(value.map((s) => [s.name.toLowerCase(), s]));

  function toggleSkill(skill) {
    const key = skill.name.toLowerCase();
    if (selectedMap.has(key)) {
      onChange(value.filter((s) => s.name.toLowerCase() !== key));
    } else {
      onChange([...value, { skillId: skill.id, name: skill.name, level: skill.level ?? 3 }]);
    }
  }

  function updateLevel(name, level) {
    onChange(value.map((s) => (s.name === name ? { ...s, level: Number(level) } : s)));
  }

  function handleGithubImport() {
    if (!ghUser.trim()) return;
    ghImport.mutate(ghUser.trim(), {
      onSuccess(data) {
        const merged = [...value];
        for (const s of data.suggestions ?? []) {
          if (!merged.some((m) => m.name.toLowerCase() === s.name.toLowerCase())) {
            merged.push({ skillId: s.skillId, name: s.name, level: s.level });
          }
        }
        onChange(merged.slice(0, 20));
      },
    });
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search skills (React, Node.js, Figma...)"
          className="flex-1 min-w-44 rounded-lg border border-[#ccc7e2] bg-white px-3 py-2 text-sm"
        />
        <div className="flex gap-1.5">
          <input
            type="text"
            value={ghUser}
            onChange={(e) => setGhUser(e.target.value)}
            placeholder="GitHub handle"
            className="w-36 rounded-lg border border-[#ccc7e2] bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            className="secondary text-xs"
            onClick={handleGithubImport}
            disabled={ghImport.isPending || !ghUser.trim()}
          >
            {ghImport.isPending ? 'Importing…' : 'Import GitHub'}
          </button>
        </div>
      </div>

      {ghImport.isError && <p className="feedback text-xs">{ghImport.error.message}</p>}

      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1">
        {items.map((skill) => {
          const active = selectedMap.has(skill.name.toLowerCase());
          return (
            <button
              key={skill.id}
              type="button"
              onClick={() => toggleSkill(skill)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                active
                  ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                  : 'bg-white text-[#1e1b35] border-[#dad6ec] hover:bg-[#f1efff]'
              }`}
            >
              {skill.name}
            </button>
          );
        })}
      </div>

      {value.length > 0 && (
        <div className="grid gap-2 pt-2 border-t border-[#e9e7f2]">
          <p className="text-xs font-semibold text-[#636178]">Skill proficiency (1–5)</p>
          {value.map((skill) => (
            <div key={skill.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium truncate">{skill.name}</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={skill.level}
                  onChange={(e) => updateLevel(skill.name, e.target.value)}
                  aria-label={`${skill.name} level`}
                  className="w-28 accent-[#4f46e5]"
                />
                <span className="w-7 text-right font-bold text-[#4f46e5]">{skill.level}/5</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
