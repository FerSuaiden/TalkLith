'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Clock3, LockKeyhole, Search, SlidersHorizontal } from 'lucide-react';
import { exercises, categories } from '@/lib/exercises';
import { categoryIcons } from './ui';
export function ExerciseLibrary({
  pro,
  initialCategory,
}: {
  pro: boolean;
  initialCategory: string;
}) {
  const [category, setCategory] = useState(
    categories.includes(initialCategory) ? initialCategory : categories[0],
  );
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('All levels');
  const filtered = exercises.filter(
    (e) =>
      (category === categories[0] || e.category === category) &&
      (level === 'All levels' || e.level === level) &&
      (e.title + ' ' + e.prompt + ' ' + e.category).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="library-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            placeholder="Find your next practice..."
            aria-label="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span>/</span>
        </div>
        <label className="level-select">
          <SlidersHorizontal size={15} />
          <select aria-label="Difficulty" value={level} onChange={(e) => setLevel(e.target.value)}>
            {['All levels', 'Foundation', 'Intermediate', 'Advanced'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="filter-tabs" aria-label="Exercise categories">
        {categories.map((c) => (
          <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="library-count">
        {filtered.length} {filtered.length === 1 ? 'exercise' : 'exercises'}
        <span>Choose a moment worth practicing.</span>
      </div>
      <div className="exercise-grid">
        {filtered.map((e) => {
          const Icon = categoryIcons[e.category];
          const locked = !e.free && !pro;
          return (
            <Link
              href={locked ? '/settings?upgrade=exercise#plan' : '/practice/' + e.id}
              className="exercise-card"
              key={e.id}
            >
              <div className="exercise-card-top">
                <div className="exercise-icon">
                  <Icon size={23} strokeWidth={1.3} />
                </div>
                <span className={'tag ' + (locked ? 'pro-tag' : '')}>
                  {locked ? (
                    <>
                      <LockKeyhole size={10} /> PRO
                    </>
                  ) : (
                    e.level
                  )}
                </span>
              </div>
              <span className="exercise-category">{e.category}</span>
              <h2>{e.title}</h2>
              <p>{e.prompt}</p>
              <div className="exercise-card-bottom">
                <span>
                  <Clock3 size={13} />
                  {e.seconds / 60} min
                </span>
                <span>
                  {locked ? 'Explore Pro' : 'Start practice'}
                  <ArrowUpRight size={15} />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <h3>No exercises match just yet.</h3>
          <p>Try a different search or category.</p>
          <button
            className="button secondary small"
            onClick={() => {
              setQuery('');
              setCategory(categories[0]);
              setLevel('All levels');
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
